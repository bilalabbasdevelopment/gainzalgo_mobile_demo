import type { Candle, Timeframe } from '../types/market';

export function clampCursor(cursor: number, length: number): number {
  if (length <= 0) return 0;
  return Math.max(0, Math.min(length - 1, cursor));
}

export function visibleCandles<T>(candles: T[], cursor: number): T[] {
  if (candles.length === 0) return [];
  const index = clampCursor(cursor, candles.length);
  return candles.slice(0, index + 1);
}

export function playbackDelayMs(speed: number): number {
  const safe = speed > 0 ? speed : 1;
  return Math.max(40, Math.round(500 / safe));
}

/* ------------------------------------------------------------------ */
/* Update interval: the site's "Tick" menu in the replay bar.          */
/* ------------------------------------------------------------------ */

/** Nominal length of each Binance interval, used to pick sensible intrabar steps. */
export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '2h': 7200,
  '4h': 14400,
  '1d': 86400,
  '1w': 604800,
  '1M': 2592000,
};

export const DELAY_INTERVALS = { '150ms': 150, '350ms': 350, '650ms': 650 } as const;
export type DelayInterval = keyof typeof DELAY_INTERVALS;

/**
 * - a delay (150/350/650ms): play advances one whole bar after that long;
 * - 'tick': one whole bar per update at the normal pace (the default);
 * - a lower timeframe: play builds the next bar from candles of that size, so it forms the way it did live.
 */
export type UpdateInterval = DelayInterval | 'tick' | Timeframe;

/** Intrabar data comes from one request of at most 1000 candles, so steps that need more are left out. */
const MAX_STEPS_PER_BAR = 1000;

export function updateIntervalOptions(chart: Timeframe): UpdateInterval[] {
  const chartSeconds = TIMEFRAME_SECONDS[chart];
  const lower = (Object.keys(TIMEFRAME_SECONDS) as Timeframe[]).filter((tf) => {
    const seconds = TIMEFRAME_SECONDS[tf];
    return seconds < chartSeconds && chartSeconds / seconds <= MAX_STEPS_PER_BAR;
  });
  return [...(Object.keys(DELAY_INTERVALS) as DelayInterval[]), 'tick', ...lower];
}

export function isIntrabarInterval(interval: UpdateInterval): interval is Timeframe {
  return interval in TIMEFRAME_SECONDS;
}

/** Menu row text, as on the site: "150ms", "1 tick", "1m", "1h", "1D". */
export function updateIntervalLabel(interval: UpdateInterval): string {
  if (interval === 'tick') return '1 tick';
  if (interval === '1d') return '1D';
  if (interval === '1w') return '1W';
  return interval;
}

/** The replay bar button shows "Tick" for the default, like the site, and the choice otherwise. */
export function updateIntervalButtonLabel(interval: UpdateInterval): string {
  return interval === 'tick' ? 'Tick' : updateIntervalLabel(interval);
}

export function stepDelayMs(interval: UpdateInterval, speed: number): number {
  if (interval in DELAY_INTERVALS) {
    const safe = speed > 0 ? speed : 1;
    return Math.max(40, Math.round(DELAY_INTERVALS[interval as DelayInterval] / safe));
  }
  return playbackDelayMs(speed);
}

/** The bar as it stood after the first `used` intrabar candles: open of the first, close of the last. */
export function formingCandle(time: number, steps: Candle[], used: number): Candle {
  const part = steps.slice(0, Math.max(1, Math.min(used, steps.length)));
  return {
    time,
    open: part[0].open,
    high: Math.max(...part.map((row) => row.high)),
    low: Math.min(...part.map((row) => row.low)),
    close: part[part.length - 1].close,
    volume: part.reduce((sum, row) => sum + row.volume, 0),
  };
}
