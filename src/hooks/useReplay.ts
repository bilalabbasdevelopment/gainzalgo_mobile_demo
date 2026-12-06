import { useEffect, useRef, useState } from 'react';
import { REPLAY_SPEEDS } from '../constants/market';
import { createReplaySession, moveReplayCursor, playbackDelayMs, replayVisible } from '../services/replay';
import { Candle } from '../types/market';

export type ReplayPhase = 'idle' | 'selecting' | 'paused' | 'playing';

export function useReplay(source: Candle[]) {
  const [phase, setPhase] = useState<ReplayPhase>('idle');
  const [cursor, setCursor] = useState(0);
  const [speed, setSpeed] = useState<(typeof REPLAY_SPEEDS)[number]>(1);
  const [total, setTotal] = useState(0);
  const sessionRef = useRef<ReturnType<typeof createReplaySession>>(null);
  const sourceRef = useRef(source);
  sourceRef.current = source;

  const active = phase === 'paused' || phase === 'playing';
  const visible = active && sessionRef.current ? replayVisible({ ...sessionRef.current, cursor }) : source;

  useEffect(() => {
    if (phase !== 'playing' || !sessionRef.current) return undefined;
    const timer = setInterval(() => {
      const session = sessionRef.current;
      if (!session) return;
      if (session.cursor >= session.candles.length - 1) {
        setPhase('paused');
        return;
      }
      const next = moveReplayCursor(session, session.cursor + 1);
      sessionRef.current = next;
      setCursor(next.cursor);
    }, playbackDelayMs(speed));
    return () => clearInterval(timer);
  }, [phase, speed]);

  const beginSelecting = () => {
    if (sourceRef.current.length === 0) return;
    setPhase('selecting');
  };

  const cancelSelecting = () => setPhase('idle');

  const startAt = (time: number) => {
    const session = createReplaySession(sourceRef.current, time);
    if (!session) return false;
    sessionRef.current = session;
    setCursor(session.cursor);
    setTotal(session.candles.length);
    setPhase('paused');
    return true;
  };

  const toggle = () => {
    if (!sessionRef.current) return;
    setPhase((current) => (current === 'playing' ? 'paused' : 'playing'));
  };

  const step = (delta: number) => {
    const session = sessionRef.current;
    if (!session) return;
    const next = moveReplayCursor(session, session.cursor + delta);
    sessionRef.current = next;
    setCursor(next.cursor);
    setPhase((current) => (current === 'playing' ? 'paused' : current));
  };

  const jumpToStart = () => {
    const session = sessionRef.current;
    if (!session) return;
    const next = moveReplayCursor(session, session.startIndex);
    sessionRef.current = next;
    setCursor(next.cursor);
    setPhase('paused');
  };

  const cycleSpeed = () => {
    setSpeed((current) => {
      const index = REPLAY_SPEEDS.indexOf(current);
      return REPLAY_SPEEDS[(index + 1) % REPLAY_SPEEDS.length];
    });
  };

  const exit = () => {
    sessionRef.current = null;
    setPhase('idle');
    setCursor(0);
    setTotal(0);
  };

  return {
    phase,
    cursor,
    speed,
    total,
    visible,
    active,
    beginSelecting,
    cancelSelecting,
    startAt,
    toggle,
    step,
    jumpToStart,
    cycleSpeed,
    exit,
  };
}
