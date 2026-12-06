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

export function findCandleIndex(candles: Candle[], time: number): number {
  return candles.findIndex((candle) => candle.time === time);
}
