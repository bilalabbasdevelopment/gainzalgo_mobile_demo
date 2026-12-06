import { Candle } from '../types/market';

export function applyKline(candles: Candle[], next: Candle): Candle[] {
  if (candles.length === 0) return [next];
  const last = candles[candles.length - 1];
  if (next.time === last.time) {
    const copy = candles.slice();
    copy[copy.length - 1] = next;
    return copy;
  }
  if (next.time > last.time) return [...candles, next];
  return candles;
}

/** Merge a fresh REST page into what is on screen (fills gaps after a reconnect). Fresh rows win. */
export function mergeCandles(current: Candle[], fresh: Candle[]): Candle[] {
  if (current.length === 0) return fresh;
  const byTime = new Map(current.map((candle) => [candle.time, candle]));
  for (const candle of fresh) byTime.set(candle.time, candle);
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export function findCandleIndex(candles: Candle[], time: number): number {
  return candles.findIndex((candle) => candle.time === time);
}
