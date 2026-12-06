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
