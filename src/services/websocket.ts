import { BINANCE_STREAM } from '../constants/market';
import { Candle, Timeframe } from '../types/market';

export interface Ticker {
  price: number;
  /** 24h change in percent, from the rolling 24h open. */
  changePercent: number;
}

interface ChartStreamHandlers {
  /** `reconnected` is true when this is not the first open; candles may have been missed. */
  onOpen?: (reconnected: boolean) => void;
  onClose?: () => void;
  onKline: (candle: Candle) => void;
  onTicker?: (ticker: Ticker) => void;
}

function connect(url: string, onMessage: (data: unknown) => void, onStatus: (open: boolean, opens: number) => void) {
  let closed = false;
  let retry = 0;
  let opens = 0;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    const current = new WebSocket(url);
    socket = current;
    current.onopen = () => {
      retry = 0;
      opens += 1;
      onStatus(true, opens);
    };
    current.onmessage = (event) => {
      try {
        onMessage(JSON.parse(String(event.data)));
      } catch {
        // Ignore malformed frames.
      }
    };
    current.onerror = () => current.close();
    current.onclose = () => {
      if (closed || socket !== current) return;
      onStatus(false, opens);
      const delay = Math.min(15_000, 1000 * 2 ** retry);
      retry += 1;
      timer = setTimeout(open, delay);
    };
  };

  open();

  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    socket?.close();
  };
}

export function parseKline(payload: unknown): Candle | null {
  if (!payload || typeof payload !== 'object') return null;
  const kline = (payload as { k?: Record<string, unknown> }).k;
  if (!kline) return null;
  const candle: Candle = {
    time: Math.floor(Number(kline.t) / 1000),
    open: Number(kline.o),
    high: Number(kline.h),
    low: Number(kline.l),
    close: Number(kline.c),
    volume: Number(kline.v),
  };
  if (!Number.isFinite(candle.time) || !Number.isFinite(candle.close)) return null;
  return candle;
}

export function parseMiniTicker(payload: unknown): Ticker | null {
  if (!payload || typeof payload !== 'object') return null;
  const row = payload as { e?: string; c?: string; o?: string };
  if (row.e !== '24hrMiniTicker') return null;
  const price = Number(row.c);
  const open = Number(row.o);
  if (!Number.isFinite(price) || !Number.isFinite(open) || open <= 0) return null;
  return { price, changePercent: ((price - open) / open) * 100 };
}

/** One connection for the chart: live candles plus the rolling 24h change. */
export function connectChartStream(symbol: string, interval: Timeframe, handlers: ChartStreamHandlers) {
  const lower = symbol.toLowerCase();
  const streams = `${lower}@kline_${interval}/${lower}@miniTicker`;
  return connect(
    `${BINANCE_STREAM}/stream?streams=${streams}`,
    (message) => {
      const data = (message as { data?: unknown }).data;
      const candle = parseKline(data);
      if (candle) {
        handlers.onKline(candle);
        return;
      }
      const ticker = parseMiniTicker(data);
      if (ticker) handlers.onTicker?.(ticker);
    },
    (open, opens) => {
      if (open) handlers.onOpen?.(opens > 1);
      else handlers.onClose?.();
    },
  );
}
