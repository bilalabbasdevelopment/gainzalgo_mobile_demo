import assert from 'node:assert/strict';
import test from 'node:test';
import { PriceAlert } from '../src/types/alerts';
import { evaluateAlerts } from '../src/services/alerts';
import { createReplaySession, moveReplayCursor, replayVisible } from '../src/services/replay';
import { isDuplicateAlert, shouldTrigger } from '../src/utils/alertLogic';
import { applyKline } from '../src/utils/candles';
import { clampCursor, playbackDelayMs, visibleCandles } from '../src/utils/replayLogic';
import { isValidDiscordWebhook, isValidEmail, parsePrice } from '../src/utils/validate';

const candle = (time: number, close: number) => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 1,
});

test('replay hides candles after the cursor', () => {
  const rows = [candle(1, 10), candle(2, 11), candle(3, 12), candle(4, 13)];
  const visible = visibleCandles(rows, 1);
  assert.deepEqual(visible.map((row) => row.time), [1, 2]);
  assert.equal(visible.some((row) => row.time > 2), false);
});

test('replay session reveals only candles up to the playhead', () => {
  const rows = [candle(1, 10), candle(2, 11), candle(3, 12), candle(4, 13)];
  const session = createReplaySession(rows, 2);
  assert.ok(session);
  assert.deepEqual(replayVisible(session).map((row) => row.time), [1, 2]);
  const forward = moveReplayCursor(session, session.cursor + 1);
  assert.deepEqual(replayVisible(forward).map((row) => row.time), [1, 2, 3]);
  const back = moveReplayCursor(forward, forward.cursor - 1);
  assert.deepEqual(replayVisible(back).map((row) => row.time), [1, 2]);
  assert.equal(playbackDelayMs(1), 500);
  assert.equal(playbackDelayMs(10) < playbackDelayMs(1), true);
});

test('replay cursor stays inside the loaded history', () => {
  assert.equal(clampCursor(-4, 5), 0);
  assert.equal(clampCursor(9, 5), 4);
  assert.equal(visibleCandles([candle(1, 1)], 0).length, 1);
});

test('live kline updates the current candle and appends a new one', () => {
  const initial = [candle(100, 10)];
  const updated = applyKline(initial, { ...candle(100, 12), high: 15, volume: 4 });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].close, 12);
  assert.equal(updated[0].high, 15);
  const appended = applyKline(updated, candle(160, 13));
  assert.deepEqual(appended.map((row) => row.time), [100, 160]);
  const ignored = applyKline(appended, candle(100, 1));
  assert.equal(ignored.length, 2);
  assert.equal(ignored[1].close, 13);
});

test('alert crossings fire once per side change', () => {
  assert.equal(shouldTrigger('crosses_above', null, 101, 100), false);
  assert.equal(shouldTrigger('crosses_above', 99, 101, 100), true);
  assert.equal(shouldTrigger('crosses_above', 101, 105, 100), false);
  assert.equal(shouldTrigger('crosses_below', 105, 99, 100), true);
  assert.equal(shouldTrigger('crosses_below', 99, 98, 100), false);
  assert.equal(shouldTrigger('reaches', 90, 110, 100), true);
  assert.equal(shouldTrigger('reaches', 110, 90, 100), true);
  assert.equal(shouldTrigger('reaches', 110, 120, 100), false);
});

test('the same crossing does not notify twice', () => {
  const alert: PriceAlert = {
    id: 'a',
    symbol: 'BTCUSDT',
    condition: 'crosses_above',
    price: 100,
    enabled: true,
    createdAt: 1,
    triggeredAt: null,
    lastDelivery: null,
  };
  const first = evaluateAlerts([alert], { BTCUSDT: 101 }, { a: 99 });
  assert.equal(first.triggered.length, 1);
  const second = evaluateAlerts([alert], { BTCUSDT: 102 }, first.nextPrevious);
  assert.equal(second.triggered.length, 0);
  const reset = evaluateAlerts([alert], { BTCUSDT: 98 }, second.nextPrevious);
  assert.equal(reset.triggered.length, 0);
  const again = evaluateAlerts([alert], { BTCUSDT: 103 }, reset.nextPrevious);
  assert.equal(again.triggered.length, 1);
});

test('duplicate alerts and destination input are rejected', () => {
  const existing: PriceAlert = {
    id: 'a',
    symbol: 'BTCUSDT',
    condition: 'crosses_above',
    price: 100,
    enabled: true,
    createdAt: 1,
    triggeredAt: null,
    lastDelivery: null,
  };
  assert.equal(isDuplicateAlert([existing], { symbol: 'BTCUSDT', condition: 'crosses_above', price: 100 }), true);
  assert.equal(isDuplicateAlert([existing], { id: 'a', symbol: 'BTCUSDT', condition: 'crosses_above', price: 100 }), false);
  assert.equal(parsePrice('0'), null);
  assert.equal(parsePrice('1,200.5'), 1200.5);
  assert.equal(isValidEmail('trader@example.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidDiscordWebhook('https://discord.com/api/webhooks/123/abc_DEF-456'), true);
  assert.equal(isValidDiscordWebhook('https://example.com/hook'), false);
});
