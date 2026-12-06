import { useEffect, useRef, useState } from 'react';
import { CHART_SYMBOL, REPLAY_SPEEDS } from '../constants/market';
import { createReplaySession, moveReplayCursor, replayVisible, ReplaySession } from '../services/replay';
import { fetchKlinesBetween } from '../services/marketData';
import { Candle, Timeframe } from '../types/market';
import {
  checkExit,
  closePosition,
  openPosition,
  OrderInput,
  Position,
  TradeResult,
  validateOrder,
} from '../utils/paperTrading';
import {
  formingCandle,
  isIntrabarInterval,
  stepDelayMs,
  TIMEFRAME_SECONDS,
  UpdateInterval,
  updateIntervalOptions,
} from '../utils/replayLogic';

export type ReplayPhase = 'idle' | 'selecting' | 'paused' | 'playing';
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

/** A bar being rebuilt from lower-timeframe candles during play. */
interface Forming {
  index: number;
  steps: Candle[];
  used: number;
}

export function useReplay(source: Candle[], timeframe: Timeframe) {
  const [phase, setPhase] = useState<ReplayPhase>('idle');
  const [cursor, setCursor] = useState(0);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [updateInterval, setUpdateInterval] = useState<UpdateInterval>('tick');
  const [forming, setForming] = useState<Candle | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [result, setResult] = useState<TradeResult | null>(null);
  const sessionRef = useRef<ReplaySession | null>(null);
  const formingRef = useRef<Forming | null>(null);
  const positionRef = useRef<Position | null>(null);
  // Intrabar candles per bar, fetched once; an empty list means "not available, step the whole bar".
  const stepsCache = useRef(new Map<string, Candle[]>());
  const loadingRef = useRef(false);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  positionRef.current = position;

  const intervalOptions = updateIntervalOptions(timeframe);
  useEffect(() => {
    if (!intervalOptions.includes(updateInterval)) setUpdateInterval('tick');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeframe]);

  const active = phase === 'paused' || phase === 'playing';
  const session = sessionRef.current;
  const revealed = active && session ? replayVisible({ ...session, cursor }) : source;
  const visible = active && forming ? [...revealed, forming] : revealed;
  const current = active && session ? forming ?? session.candles[cursor] ?? null : null;
  const atEnd = active && session ? cursor >= session.candles.length - 1 && !forming : false;

  const closeOn = (open: Position, exit: { price: number; reason: TradeResult['reason'] }, time: number) => {
    positionRef.current = null;
    setPosition(null);
    setResult(closePosition(open, exit.price, time, exit.reason));
    setPhase('paused');
  };

  const clearForming = () => {
    formingRef.current = null;
    setForming(null);
  };

  /**
   * Moves the playhead by whole bars. Going forward, every newly revealed bar is checked
   * against the paper position's TP/SL, and the move stops on the bar that closes it.
   */
  const moveTo = (next: number) => {
    const live = sessionRef.current;
    if (!live) return;
    const target = moveReplayCursor(live, next).cursor;
    let landed = target;
    const open = positionRef.current;
    if (open && target > live.cursor) {
      for (let index = live.cursor + 1; index <= target; index += 1) {
        const candle = live.candles[index];
        const exit = checkExit(open, candle);
        if (exit) {
          landed = index;
          closeOn(open, exit, candle.time);
          break;
        }
      }
    }
    if (open && target < live.cursor && live.candles[target].time < open.entryTime) {
      // Cannot rewind past the bar the open position was entered on.
      landed = live.candles.findIndex((candle) => candle.time === open.entryTime);
    }
    sessionRef.current = { ...live, cursor: landed };
    setCursor(landed);
  };

  /** Reveals one more intrabar candle of the forming bar; returns false once the bar is complete or a trade closed. */
  const applyStep = (): boolean => {
    const live = sessionRef.current;
    const building = formingRef.current;
    if (!live || !building) return false;
    const used = building.used + 1;
    const step = building.steps[used - 1];
    const open = positionRef.current;
    const bar = live.candles[building.index];
    if (used >= building.steps.length) {
      // Bar complete: show the real bar (identical OHLC) and move the playhead onto it.
      clearForming();
      sessionRef.current = { ...live, cursor: building.index };
      setCursor(building.index);
      const exit = open ? checkExit(open, step) : null;
      if (open && exit) closeOn(open, exit, step.time);
      return false;
    }
    formingRef.current = { ...building, used };
    setForming(formingCandle(bar.time, building.steps, used));
    const exit = open ? checkExit(open, step) : null;
    if (open && exit) {
      closeOn(open, exit, step.time);
      return false;
    }
    return true;
  };

  /** Intrabar candles for the bar at `index`, or undefined while they load (the load starts here). */
  const stepsFor = (live: ReplaySession, index: number, interval: Timeframe): Candle[] | undefined => {
    const key = `${index}:${interval}`;
    const cached = stepsCache.current.get(key);
    if (cached) return cached;
    if (!loadingRef.current) {
      loadingRef.current = true;
      const bar = live.candles[index];
      const end = live.candles[index + 1]?.time ?? bar.time + TIMEFRAME_SECONDS[timeframe];
      fetchKlinesBetween(CHART_SYMBOL, interval, bar.time, end)
        .then((steps) => stepsCache.current.set(key, steps))
        .catch(() => stepsCache.current.set(key, []))
        .finally(() => {
          loadingRef.current = false;
        });
    }
    return undefined;
  };

  /** One playback update, following the chosen update interval. */
  const advance = () => {
    const live = sessionRef.current;
    if (!live) return;
    if (formingRef.current) {
      applyStep();
      return;
    }
    const next = live.cursor + 1;
    if (next >= live.candles.length) {
      setPhase('paused');
      return;
    }
    if (!isIntrabarInterval(updateInterval)) {
      moveTo(next);
      return;
    }
    const steps = stepsFor(live, next, updateInterval);
    if (steps === undefined) return; // still loading; try again on the next update
    if (steps.length === 0) {
      moveTo(next);
      return;
    }
    formingRef.current = { index: next, steps, used: 0 };
    applyStep();
  };

  useEffect(() => {
    if (phase !== 'playing') return undefined;
    const timer = setInterval(advance, stepDelayMs(updateInterval, speed));
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, speed, updateInterval]);

  const reset = () => {
    sessionRef.current = null;
    positionRef.current = null;
    stepsCache.current.clear();
    clearForming();
    setPosition(null);
    setResult(null);
    setCursor(0);
  };

  const beginSelecting = () => {
    if (sourceRef.current.length === 0) return;
    reset();
    setPhase('selecting');
  };

  const cancelSelecting = () => setPhase('idle');

  const startAt = (time: number) => {
    const created = createReplaySession(sourceRef.current, time);
    if (!created) return false;
    reset();
    sessionRef.current = created;
    setCursor(created.cursor);
    setPhase('paused');
    return true;
  };

  const toggle = () => {
    if (!sessionRef.current) return;
    setPhase((now) => (now === 'playing' ? 'paused' : 'playing'));
  };

  /** Step forward always moves one whole bar, as on the site; a half-formed bar is finished first. */
  const stepForward = () => {
    const live = sessionRef.current;
    if (!live) return;
    setPhase('paused');
    if (formingRef.current) {
      while (applyStep()) {
        // reveal the rest of the forming bar, checking TP/SL on each intrabar candle
      }
      return;
    }
    moveTo(live.cursor + 1);
  };

  const stepBack = () => {
    const live = sessionRef.current;
    if (!live) return;
    setPhase('paused');
    const building = formingRef.current;
    if (building) {
      // Dropping the half-formed bar is the step back, unless the open trade was entered on it.
      const open = positionRef.current;
      if (open && open.entryTime === live.candles[building.index].time) return;
      clearForming();
      return;
    }
    moveTo(live.cursor - 1);
  };

  /** "Jump to real time": reveal every loaded bar up to the latest one. */
  const jumpToEnd = () => {
    const live = sessionRef.current;
    if (!live) return;
    setPhase('paused');
    if (formingRef.current) {
      const hadPosition = positionRef.current != null;
      while (applyStep()) {
        // finish the forming bar first so its remaining intrabar candles are checked
      }
      if (hadPosition && positionRef.current == null) return; // the trade closed inside that bar
    }
    moveTo(live.candles.length - 1);
  };

  const cycleSpeed = () => {
    setSpeed((now) => REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(now) + 1) % REPLAY_SPEEDS.length]);
  };

  /** Opens a simulated position at the close of the current replay bar (or of the bar as formed so far). */
  const placeOrder = (order: Omit<OrderInput, 'entryPrice'>): string | null => {
    if (!current) return 'Start Replay first.';
    if (positionRef.current) return 'Close the open position first.';
    const full: OrderInput = { ...order, entryPrice: current.close };
    const problem = validateOrder(full);
    if (problem) return problem;
    const opened = openPosition(full, current.time);
    positionRef.current = opened;
    setPosition(opened);
    setResult(null);
    return null;
  };

  const closeTrade = () => {
    const open = positionRef.current;
    if (!open || !current) return;
    positionRef.current = null;
    setPosition(null);
    setResult(closePosition(open, current.close, current.time, 'manual'));
  };

  const exit = () => {
    reset();
    setPhase('idle');
  };

  return {
    phase,
    active,
    speed,
    updateInterval,
    intervalOptions,
    cursor,
    total: session?.candles.length ?? 0,
    visible,
    current,
    forming: forming != null,
    atEnd,
    position,
    result,
    dismissResult: () => setResult(null),
    beginSelecting,
    cancelSelecting,
    startAt,
    toggle,
    stepForward,
    stepBack,
    jumpToEnd,
    cycleSpeed,
    setUpdateInterval,
    placeOrder,
    closeTrade,
    exit,
  };
}
