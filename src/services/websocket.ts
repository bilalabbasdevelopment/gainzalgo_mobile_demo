import { Candle, Timeframe } from '../types/market';

interface SocketHandlers {
  onOpen?: () => void;
  onClose?: () => void;
  onKline: (candle: Candle) => void;
}

function connect(url: string, onMessage: (data: unknown) => void, onStatus?: (open: boolean) => void) {
  let closed = false;
  let retry = 0;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    socket = new WebSocket(url);
    socket.onopen = () => {
      retry = 0;
      onStatus?.(true);
    };
    socket.onmessage = (event) => {
      try {
        onMessage(JSON.parse(String(event.data)));
      } catch {
        // Ignore malformed frames.
      }
    };
    socket.onerror = () => {
      socket?.close();
    };
    socket.onclose = () => {
      onStatus?.(false);
      if (closed) return;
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

function asCandle(payload: unknown): Candle | null {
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

export function connectKline(symbol: string, interval: Timeframe, handlers: SocketHandlers) {
  const stream = `${symbol.toLowerCase()}@kline_${interval}`;
  return connect(
    `wss://stream.binance.com:9443/ws/${stream}`,
    (data) => {
      const candle = asCandle(data);
      if (candle) handlers.onKline(candle);
    },
    (open) => {
      if (open) handlers.onOpen?.();
      else handlers.onClose?.();
    },
  );
}

export function connectMiniTickers(
  symbols: string[],
  onPrice: (symbol: string, price: number) => void,
  onStatus?: (open: boolean) => void,
) {
  const unique = Array.from(new Set(symbols.map((symbol) => symbol.toUpperCase()))).filter(Boolean);
  if (unique.length === 0) return () => undefined;

  const streams = unique.map((symbol) => `${symbol.toLowerCase()}@miniTicker`).join('/');
  let pending: Record<string, number> = {};
  let flushTimer: ReturnType<typeof setTimeout> | undefined;

  const flush = () => {
    flushTimer = undefined;
    const batch = pending;
    pending = {};
    for (const [symbol, price] of Object.entries(batch)) onPrice(symbol, price);
  };

  const stop = connect(
    `wss://stream.binance.com:9443/stream?streams=${streams}`,
    (data) => {
      const row = (data as { data?: { s?: string; c?: string } }).data;
      if (!row?.s || row.c == null) return;
      const price = Number(row.c);
      if (!Number.isFinite(price)) return;
      pending[row.s.toUpperCase()] = price;
      if (!flushTimer) flushTimer = setTimeout(flush, 300);
    },
    onStatus,
  );

  return () => {
    if (flushTimer) clearTimeout(flushTimer);
    stop();
  };
}
