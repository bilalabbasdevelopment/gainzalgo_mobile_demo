/**
 * Demo BUY/SELL signal engine.
 *
 * GainzAlgo V2 Alpha signals are proprietary and have no public API, so alerts
 * in this demo watch a transparent stand-in: an EMA 9 / EMA 21 crossover on
 * closed candles. The app draws these markers on the chart and the alert
 * server fires alerts from the same function, so what you see is what fires.
 */

export interface SignalCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export type SignalSide = 'buy' | 'sell';

export interface Signal {
  time: number;
  side: SignalSide;
  price: number;
}

export const SIGNAL_FAST_PERIOD = 9;
export const SIGNAL_SLOW_PERIOD = 21;
export const SIGNAL_SOURCE_LABEL = `Demo signals · EMA ${SIGNAL_FAST_PERIOD}/${SIGNAL_SLOW_PERIOD} cross`;

/** Exponential moving average seeded with a simple average. Entries before the seed are NaN. */
export function ema(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(Number.NaN);
  if (period <= 0 || values.length < period) return out;
  let seed = 0;
  for (let index = 0; index < period; index += 1) seed += values[index];
  let previous = seed / period;
  out[period - 1] = previous;
  const k = 2 / (period + 1);
  for (let index = period; index < values.length; index += 1) {
    previous = values[index] * k + previous * (1 - k);
    out[index] = previous;
  }
  return out;
}

/** Every crossover in the series. Pass closed candles only. */
export function computeSignals(candles: SignalCandle[]): Signal[] {
  const closes = candles.map((candle) => candle.close);
  const fast = ema(closes, SIGNAL_FAST_PERIOD);
  const slow = ema(closes, SIGNAL_SLOW_PERIOD);
  const signals: Signal[] = [];
  for (let index = 1; index < candles.length; index += 1) {
    const before = fast[index - 1] - slow[index - 1];
    const after = fast[index] - slow[index];
    if (!Number.isFinite(before) || !Number.isFinite(after)) continue;
    if (before <= 0 && after > 0) signals.push({ time: candles[index].time, side: 'buy', price: candles[index].close });
    else if (before >= 0 && after < 0) signals.push({ time: candles[index].time, side: 'sell', price: candles[index].close });
  }
  return signals;
}

/** The signal printed by the newest closed candle, if any. */
export function signalOnLastCandle(candles: SignalCandle[]): Signal | null {
  if (candles.length < SIGNAL_SLOW_PERIOD + 1) return null;
  // Only the tail matters; EMA needs some warm-up history to settle.
  const window = candles.slice(-Math.max(SIGNAL_SLOW_PERIOD * 6, 150));
  const signals = computeSignals(window);
  const last = signals[signals.length - 1];
  return last && last.time === candles[candles.length - 1].time ? last : null;
}
