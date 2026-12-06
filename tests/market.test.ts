import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchKlines } from '../src/services/marketData';
import { connectKline } from '../src/services/websocket';
import { Timeframe } from '../src/types/market';

async function waitFor(check: () => boolean, timeoutMs = 12_000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('timed out waiting for market data');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

test('historical BTCUSDT candles load for each timeframe', async () => {
  const frames: Timeframe[] = ['1m', '5m', '15m', '1h', '4h', '1d'];
  for (const timeframe of frames) {
    const candles = await fetchKlines('BTCUSDT', timeframe, 30);
    assert.ok(candles.length >= 20, `${timeframe} returned ${candles.length} candles`);
    const last = candles[candles.length - 1];
    assert.ok(last.close > 0);
    assert.ok(last.high >= last.low);
    assert.ok(last.time > candles[0].time);
  }
});

test('live kline socket matches the selected timeframe and reconnects', async () => {
  const Original = globalThis.WebSocket;
  const opened: WebSocket[] = [];
  class CountingSocket extends Original {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      opened.push(this);
    }
  }
  globalThis.WebSocket = CountingSocket as typeof WebSocket;

  let opens = 0;
  const stop = connectKline('BTCUSDT', '5m', {
    onOpen: () => {
      opens += 1;
    },
    onKline: () => undefined,
  });

  try {
    await waitFor(() => opens >= 1 && opened.length >= 1);
    const first = opened[0];
    const payload = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no kline frame')), 12_000);
      first.addEventListener('message', (event) => {
        clearTimeout(timer);
        resolve(String(event.data));
      });
    });
    const body = JSON.parse(payload) as { k?: { s?: string; i?: string; c?: string } };
    assert.equal(body.k?.s, 'BTCUSDT');
    assert.equal(body.k?.i, '5m');
    assert.ok(Number(body.k?.c) > 0);

    first.close();
    await waitFor(() => opens >= 2);
    assert.ok(opened.length >= 2);
  } finally {
    stop();
    globalThis.WebSocket = Original;
  }
});
