import { Candle } from '../types/market';
import { findCandleIndex } from '../utils/candles';
import { clampCursor, playbackDelayMs, visibleCandles } from '../utils/replayLogic';

export interface ReplaySession {
  candles: Candle[];
  startIndex: number;
  cursor: number;
}

export function createReplaySession(source: Candle[], time: number): ReplaySession | null {
  const startIndex = findCandleIndex(source, time);
  if (startIndex < 0) return null;
  return {
    candles: source.slice(),
    startIndex,
    cursor: startIndex,
  };
}

export function replayVisible(session: ReplaySession): Candle[] {
  return visibleCandles(session.candles, session.cursor);
}

export function moveReplayCursor(session: ReplaySession, cursor: number): ReplaySession {
  return { ...session, cursor: clampCursor(cursor, session.candles.length) };
}

export { playbackDelayMs };
