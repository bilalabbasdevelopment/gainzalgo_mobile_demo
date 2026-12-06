import { useEffect, useRef, useState } from 'react';
import { CHART_SYMBOL } from '../constants/market';
import { fetch24hChange, fetchKlines } from '../services/marketData';
import { connectChartStream } from '../services/websocket';
import { Candle, Timeframe } from '../types/market';
import { applyKline, mergeCandles } from '../utils/candles';

export function useMarketData(timeframe: Timeframe, live: boolean) {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [price, setPrice] = useState<number | null>(null);
  const [changePercent, setChangePercent] = useState<number | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const liveRef = useRef(live);
  const wasLiveRef = useRef(live);
  const pendingRef = useRef<Candle | null>(null);
  // Bumped on every timeframe change so late responses for the old one are dropped.
  const generationRef = useRef(0);
  liveRef.current = live;

  const backfill = (generation: number) => {
    fetchKlines(CHART_SYMBOL, timeframe)
      .then((rows) => {
        if (generation !== generationRef.current) return;
        setCandles((current) => mergeCandles(current, rows));
        setError(null);
      })
      .catch(() => {
        // Keep what is on screen; the live stream keeps updating it.
      });
  };

  useEffect(() => {
    const generation = ++generationRef.current;
    setCandles([]);
    setLoading(true);
    setError(null);

    fetchKlines(CHART_SYMBOL, timeframe)
      .then((rows) => {
        if (generation !== generationRef.current) return;
        setCandles((current) => mergeCandles(rows, current));
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (generation !== generationRef.current) return;
        setError(reason instanceof Error ? reason.message : 'Unable to load candles');
        setLoading(false);
      });

    fetch24hChange(CHART_SYMBOL)
      .then((ticker) => {
        if (generation !== generationRef.current) return;
        setPrice((current) => current ?? ticker.price);
        setChangePercent((current) => current ?? ticker.changePercent);
      })
      .catch(() => undefined);
  }, [timeframe, reloadToken]);

  // Coming back from Replay: pull anything that closed while live updates were paused.
  useEffect(() => {
    if (live && !wasLiveRef.current) backfill(generationRef.current);
    wasLiveRef.current = live;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  useEffect(() => {
    if (!live) {
      setConnected(false);
      return;
    }
    const generation = generationRef.current;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      flushTimer = undefined;
      const next = pendingRef.current;
      pendingRef.current = null;
      if (!next || !liveRef.current || generation !== generationRef.current) return;
      setCandles((current) => applyKline(current, next));
    };

    const stop = connectChartStream(CHART_SYMBOL, timeframe, {
      onOpen: (reconnected) => {
        setConnected(true);
        if (reconnected) backfill(generation);
      },
      onClose: () => setConnected(false),
      onTicker: (ticker) => {
        setPrice(ticker.price);
        setChangePercent(ticker.changePercent);
      },
      onKline: (candle) => {
        if (!liveRef.current) return;
        pendingRef.current = candle;
        if (!flushTimer) flushTimer = setTimeout(flush, 200);
      },
    });

    return () => {
      if (flushTimer) clearTimeout(flushTimer);
      pendingRef.current = null;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, timeframe]);

  return {
    candles,
    loading,
    error,
    connected,
    price,
    changePercent,
    reload: () => setReloadToken((value) => value + 1),
  };
}
