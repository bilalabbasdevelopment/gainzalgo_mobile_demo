import assert from 'node:assert/strict';
import test from 'node:test';
import { computeSignals, ema, signalOnLastCandle } from '../shared/signals';
import { createReplaySession, moveReplayCursor, replayVisible } from '../src/services/replay';
import { parseKline, parseMiniTicker } from '../src/services/websocket';
import { applyKline, mergeCandles } from '../src/utils/candles';
import { checkExit, closePosition, openPosition, pnlAt, validateOrder } from '../src/utils/paperTrading';
import {
  clampCursor,
  formingCandle,
  isIntrabarInterval,
  playbackDelayMs,
  stepDelayMs,
  updateIntervalButtonLabel,
  updateIntervalOptions,
  visibleCandles,
} from '../src/utils/replayLogic';

const candle = (time: number, close: number, extra: Partial<{ open: number; high: number; low: number }> = {}) => ({
  time,
  open: extra.open ?? close,
  high: extra.high ?? close,
  low: extra.low ?? close,
  close,
  volume: 1,
});

/** 40 falling closes then 20 rising ones: one clear EMA 9/21 bullish cross. */
function vShape() {
  const rows = [];
  for (let i = 0; i < 40; i += 1) rows.push(candle(i * 60, 200 - i));
  for (let i = 0; i < 20; i += 1) rows.push(candle((40 + i) * 60, 160 + i * 4));
  return rows;
}

test('replay hides candles after the playhead and steps forward', () => {
  const rows = [candle(1, 10), candle(2, 11), candle(3, 12), candle(4, 13)];
  assert.deepEqual(visibleCandles(rows, 1).map((row) => row.time), [1, 2]);
  const session = createReplaySession(rows, 2);
  assert.ok(session);
  assert.deepEqual(replayVisible(session).map((row) => row.time), [1, 2]);
  const forward = moveReplayCursor(session, session.cursor + 1);
  assert.deepEqual(replayVisible(forward).map((row) => row.time), [1, 2, 3]);
  assert.equal(clampCursor(9, 4), 3);
  assert.equal(playbackDelayMs(1), 500);
  assert.ok(playbackDelayMs(10) < playbackDelayMs(1));
});

test('live klines update the forming candle and a reconnect backfill fills gaps', () => {
  const updated = applyKline([candle(100, 10)], { ...candle(100, 12), high: 15 });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].high, 15);
  assert.deepEqual(applyKline(updated, candle(160, 13)).map((row) => row.time), [100, 160]);

  // Socket dropped between 160 and 340; REST page brings back 220 and 280.
  const onScreen = [candle(100, 10), candle(160, 11), candle(340, 14)];
  const fresh = [candle(160, 11.5), candle(220, 12), candle(280, 13)];
  const merged = mergeCandles(onScreen, fresh);
  assert.deepEqual(merged.map((row) => row.time), [100, 160, 220, 280, 340]);
  assert.equal(merged[1].close, 11.5);
});

test('stream frames parse into candles and the rolling 24h change', () => {
  const kline = parseKline({ k: { t: 60_000, o: '1', h: '3', l: '0.5', c: '2', v: '9' } });
  assert.deepEqual(kline, { time: 60, open: 1, high: 3, low: 0.5, close: 2, volume: 9 });
  const ticker = parseMiniTicker({ e: '24hrMiniTicker', c: '110', o: '100' });
  assert.ok(ticker);
  assert.equal(ticker.price, 110);
  assert.equal(Math.round(ticker.changePercent), 10);
  assert.equal(parseMiniTicker({ e: 'kline' }), null);
});

test('demo signals: EMA cross prints one BUY on the turn and none on a flat series', () => {
  const values = ema([1, 2, 3, 4, 5], 3);
  assert.ok(Number.isNaN(values[1]));
  assert.equal(values[2], 2);
  assert.equal(values[3], 3);

  const signals = computeSignals(vShape());
  assert.equal(signals.length, 1);
  assert.equal(signals[0].side, 'buy');
  assert.ok(signals[0].time > 40 * 60);

  const flat = Array.from({ length: 60 }, (_, i) => candle(i * 60, 100));
  assert.equal(computeSignals(flat).length, 0);

  const rows = vShape();
  const at = rows.findIndex((row) => row.time === signals[0].time);
  assert.equal(signalOnLastCandle(rows.slice(0, at + 1))?.side, 'buy');
  assert.equal(signalOnLastCandle(rows.slice(0, at + 2)), null);
});

test('paper trading validates TP/SL sides and settles on later candles', () => {
  assert.match(validateOrder({ side: 'buy', size: 0, entryPrice: 100, takeProfit: null, stopLoss: null })!, /size/);
  assert.match(validateOrder({ side: 'buy', size: 1, entryPrice: 100, takeProfit: 90, stopLoss: null })!, /TP must be above/);
  assert.match(validateOrder({ side: 'sell', size: 1, entryPrice: 100, takeProfit: null, stopLoss: 95 })!, /SL must be above/);
  assert.equal(validateOrder({ side: 'sell', size: 1, entryPrice: 100, takeProfit: 90, stopLoss: 105 }), null);

  const long = openPosition({ side: 'buy', size: 2, entryPrice: 100, takeProfit: 110, stopLoss: 95 }, 1000);
  assert.equal(pnlAt(long, 103), 6);
  assert.equal(checkExit(long, candle(1000, 120, { high: 120, low: 80 })), null, 'the entry candle never settles');
  assert.equal(checkExit(long, candle(1060, 104, { high: 108, low: 97 })), null);
  assert.deepEqual(checkExit(long, candle(1120, 109, { high: 111, low: 99 })), { price: 110, reason: 'take_profit' });
  assert.deepEqual(checkExit(long, candle(1120, 100, { high: 112, low: 94 })), { price: 95, reason: 'stop_loss' }, 'both hit: SL first');
  assert.deepEqual(checkExit(long, candle(1120, 90, { open: 92, high: 93, low: 89 })), { price: 92, reason: 'stop_loss' }, 'gap fills at open');

  const short = openPosition({ side: 'sell', size: 1, entryPrice: 100, takeProfit: 90, stopLoss: null }, 0);
  const exit = checkExit(short, candle(60, 91, { high: 99, low: 89 }));
  assert.deepEqual(exit, { price: 90, reason: 'take_profit' });
  const result = closePosition(short, exit!.price, 60, exit!.reason);
  assert.equal(result.pnl, 10);
  assert.equal(result.pnlPercent, 10);
});

test('the replay update interval offers delays, 1 tick and lower timeframes that fit one request', () => {
  assert.deepEqual(updateIntervalOptions('1h'), ['150ms', '350ms', '650ms', 'tick', '1m', '3m', '5m', '15m', '30m']);
  // A 1D bar has 1440 one-minute candles, more than one request returns, so 1m is left out.
  assert.deepEqual(updateIntervalOptions('1d').slice(4), ['3m', '5m', '15m', '30m', '1h', '2h', '4h']);
  assert.deepEqual(updateIntervalOptions('1m'), ['150ms', '350ms', '650ms', 'tick']);
  assert.equal(updateIntervalButtonLabel('tick'), 'Tick');
  assert.equal(isIntrabarInterval('5m'), true);
  assert.equal(isIntrabarInterval('350ms'), false);
  assert.equal(stepDelayMs('350ms', 1), 350);
  assert.equal(stepDelayMs('350ms', 5), 70);
  assert.equal(stepDelayMs('tick', 2), playbackDelayMs(2));
});

test('a forming bar takes the first open, running high and low, and the latest close', () => {
  const steps = [
    { ...candle(3600, 101, { open: 100, high: 102, low: 99 }), volume: 1 },
    { ...candle(3660, 98, { open: 101, high: 103, low: 97 }), volume: 2 },
    { ...candle(3720, 99, { open: 98, high: 100, low: 96 }), volume: 3 },
  ];
  assert.deepEqual(formingCandle(3600, steps, 2), { time: 3600, open: 100, high: 103, low: 97, close: 98, volume: 3 });
  assert.deepEqual(formingCandle(3600, steps, 3), { time: 3600, open: 100, high: 103, low: 96, close: 99, volume: 6 });
});
