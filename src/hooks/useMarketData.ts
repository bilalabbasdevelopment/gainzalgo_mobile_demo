import { useEffect, useRef, useState } from 'react';
import { CHART_SYMBOL } from '../constants/market';
import { fetch24hChange, fetchKlines } from '../services/marketData';
import { connectKline } from '../services/websocket';
import { Candle, Timeframe } from '../types/market';
import { applyKline } from '../utils/candles';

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
  liveRef.current = live;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchKlines(CHART_SYMBOL, timeframe)
      .then((rows) => {
        if (cancelled) return;
        setCandles(rows);
        const last = rows[rows.length - 1];
        if (last) setPrice(last.close);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : 'Unable to load candles');
        setLoading(false);
      });

    fetch24hChange(CHART_SYMBOL)
      .then((ticker) => {
        if (cancelled) return;
        setPrice(ticker.price);
        setChangePercent(ticker.changePercent);
      })
      .catch(() => {
        if (!cancelled) setChangePercent(null);
      });

    return () => {
      cancelled = true;
    };
  }, [timeframe, reloadToken]);

  useEffect(() => {
    if (live && !wasLiveRef.current) {
      fetchKlines(CHART_SYMBOL, timeframe)
        .then((rows) => {
          setCandles(rows);
          const last = rows[rows.length - 1];
          if (last) setPrice(last.close);
          setError(null);
        })
        .catch(() => {
          // Keep the last good candles on screen if the refresh fails.
        });
    }
    wasLiveRef.current = live;
  }, [live, timeframe]);

  useEffect(() => {
    if (!live) {
      setConnected(false);
      return;
    }

    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      flushTimer = undefined;
      const next = pendingRef.current;
      if (!next || !liveRef.current) return;
      setPrice(next.close);
      setCandles((current) => applyKline(current, next));
    };

    const stop = connectKline(CHART_SYMBOL, timeframe, {
      onOpen: () => setConnected(true),
      onClose: () => setConnected(false),
      onKline: (candle) => {
        if (!liveRef.current) return;
        pendingRef.current = candle;
        if (!flushTimer) flushTimer = setTimeout(flush, 200);
      },
    });

    return () => {
      if (flushTimer) clearTimeout(flushTimer);
      stop();
    };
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
