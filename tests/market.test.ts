import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchKlines, fetchKlinesBetween, searchUsdtSymbols } from '../src/services/marketData';
import { formingCandle } from '../src/utils/replayLogic';
import { connectChartStream } from '../src/services/websocket';
import { Timeframe } from '../src/types/market';

async function waitFor(check: () => boolean, timeoutMs = 15_000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting for market data');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

test('historical BTCUSDT candles load from the market-data mirror for each timeframe', async () => {
  const frames: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
  for (const timeframe of frames) {
    const candles = await fetchKlines('BTCUSDT', timeframe, 30);
    assert.ok(candles.length >= 20, `${timeframe} returned ${candles.length} candles`);
    const last = candles[candles.length - 1];
    assert.ok(last.close > 0 && last.high >= last.low);
    assert.ok(last.time > candles[0].time);
  }
  const deep = await fetchKlines('BTCUSDT', '1h');
  assert.equal(deep.length, 1000, 'Replay gets 1000 bars of history');
});

test('instrument search finds USDT markets', async () => {
  const rows = await searchUsdtSymbols('eth');
  assert.ok(rows.some((row) => row.symbol === 'ETHUSDT'));
});

test('chart stream delivers candles for the timeframe plus 24h change, and reconnects', async () => {
  const Original = globalThis.WebSocket;
  const opened: WebSocket[] = [];
  class CountingSocket extends Original {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      opened.push(this);
    }
  }
  globalThis.WebSocket = CountingSocket as typeof WebSocket;

  const opens: boolean[] = [];
  let candles = 0;
  let tickers = 0;
  const stop = connectChartStream('BTCUSDT', '5m', {
    onOpen: (reconnected) => opens.push(reconnected),
    onKline: (candle) => {
      assert.ok(candle.close > 0);
      assert.equal(candle.time % 300, 0, 'kline belongs to the 5m timeframe');
      candles += 1;
    },
    onTicker: (ticker) => {
      assert.ok(ticker.price > 0 && Number.isFinite(ticker.changePercent));
      tickers += 1;
    },
  });

  try {
    await waitFor(() => candles > 0 && tickers > 0);
    assert.deepEqual(opens, [false]);
    opened[0].close();
    await waitFor(() => opens.length >= 2);
    assert.equal(opens[1], true, 'second open is flagged so the app backfills');
  } finally {
    stop();
    globalThis.WebSocket = Original;
  }
});

test('intrabar replay: the 1m candles inside a closed 1h bar rebuild that bar exactly', async () => {
  const hours = await fetchKlines('BTCUSDT', '1h', 3);
  const bar = hours[0];
  const minutes = await fetchKlinesBetween('BTCUSDT', '1m', bar.time, hours[1].time);
  assert.equal(minutes.length, 60);
  const rebuilt = formingCandle(bar.time, minutes, minutes.length);
  assert.equal(rebuilt.open, bar.open);
  assert.equal(rebuilt.high, bar.high);
  assert.equal(rebuilt.low, bar.low);
  assert.equal(rebuilt.close, bar.close);
  assert.ok(Math.abs(rebuilt.volume - bar.volume) < 1e-6 * Math.max(1, bar.volume));
});
