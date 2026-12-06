import type { AlertTimeframe } from '../../shared/alerts';
import { signalOnLastCandle, type Signal, type SignalCandle } from '../../shared/signals';

export const REST_BASE = process.env.BINANCE_REST_BASE || 'https://data-api.binance.vision';
export const STREAM_BASE = process.env.BINANCE_STREAM_BASE || 'wss://data-stream.binance.vision';

const BUFFER_SIZE = 300;

export interface WatchKey {
  symbol: string;
  timeframe: AlertTimeframe;
}

type SignalHandler = (key: WatchKey, signal: Signal) => void | Promise<void>;

function keyOf(key: WatchKey): string {
  return `${key.symbol.toLowerCase()}@kline_${key.timeframe}`;
}

export async function fetchClosedCandles(symbol: string, timeframe: AlertTimeframe, limit = BUFFER_SIZE): Promise<SignalCandle[]> {
  const response = await fetch(
    `${REST_BASE}/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${timeframe}&limit=${limit}`,
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!response.ok) throw new Error(`klines ${symbol} ${timeframe}: ${response.status}`);
  const rows = (await response.json()) as unknown[][];
  const now = Date.now();
  return rows
    .filter((row) => Number(row[6]) < now) // close time in the past = closed candle
    .map((row) => ({
      time: Math.floor(Number(row[0]) / 1000),
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
    }));
}

/**
 * Keeps one Binance combined stream open for every (symbol, timeframe) that an
 * enabled alert needs, and reports a signal when a candle closes on one.
 */
export class SignalWatcher {
  private buffers = new Map<string, SignalCandle[]>();
  /** Newest closed-candle time already checked for a signal, per stream. */
  private evaluated = new Map<string, number>();
  private socket: WebSocket | null = null;
  private streams = '';
  private retry = 0;
  private retryTimer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(private readonly onSignal: SignalHandler) {}

  setKeys(keys: WatchKey[]) {
    const unique = new Map(keys.map((key) => [keyOf(key), key]));
    for (const name of this.buffers.keys()) {
      if (!unique.has(name)) {
        this.buffers.delete(name);
        this.evaluated.delete(name);
      }
    }
    const streams = [...unique.keys()].sort().join('/');
    if (streams === this.streams) return;
    this.streams = streams;
    for (const [name, key] of unique) if (!this.buffers.has(name)) void this.seed(name, key);
    this.reconnect();
  }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close();
    }
  }

  private async seed(name: string, key: WatchKey, recover = false) {
    try {
      this.absorb(name, await fetchClosedCandles(key.symbol, key.timeframe), recover);
    } catch (error) {
      console.error(`Seeding ${name} failed:`, error instanceof Error ? error.message : error);
    }
  }

  /**
   * Merge a REST page of closed candles into the buffer. On first seed nothing
   * fires (those signals are history). On `recover` (after a dropped socket),
   * every candle that closed while disconnected is checked in order, so a
   * signal printed during the outage still fires.
   */
  absorb(name: string, candles: SignalCandle[], recover: boolean) {
    // A close that arrived over the socket while fetching is kept by merging.
    const existing = this.buffers.get(name) ?? [];
    const merged = new Map(candles.map((candle) => [candle.time, candle]));
    for (const candle of existing) merged.set(candle.time, candle);
    const buffer = [...merged.values()].sort((a, b) => a.time - b.time).slice(-BUFFER_SIZE);
    this.buffers.set(name, buffer);
    const newest = buffer[buffer.length - 1]?.time;
    if (newest == null) return;

    const checkedUpTo = this.evaluated.get(name);
    if (recover && checkedUpTo != null) {
      for (let index = 0; index < buffer.length; index += 1) {
        if (buffer[index].time <= checkedUpTo) continue;
        this.emit(name, signalOnLastCandle(buffer.slice(0, index + 1)));
      }
    }
    if (checkedUpTo == null || newest > checkedUpTo) this.evaluated.set(name, newest);
  }

  private emit(name: string, signal: Signal | null) {
    if (!signal) return;
    const [symbol, interval] = name.split('@kline_');
    void this.onSignal({ symbol: symbol.toUpperCase(), timeframe: interval as AlertTimeframe }, signal);
  }

  private reconnect() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const previous = this.socket;
    this.socket = null;
    if (previous) {
      // Detach first: closing a socket that is still connecting fires its error handler.
      previous.onopen = previous.onmessage = previous.onerror = previous.onclose = null;
      previous.close();
    }
    if (!this.streams || this.stopped) return;

    const socket = new WebSocket(`${STREAM_BASE}/stream?streams=${this.streams}`);
    this.socket = socket;
    let opened = false;
    socket.onopen = () => {
      if (this.retry > 0) {
        // Refill anything missed while disconnected.
        for (const name of this.buffers.keys()) {
          const [symbol, interval] = name.split('@kline_');
          void this.seed(name, { symbol: symbol.toUpperCase(), timeframe: interval as AlertTimeframe }, true);
        }
      }
      opened = true;
      this.retry = 0;
    };
    socket.onmessage = (event) => this.handle(String(event.data));
    // close() on a socket that is still connecting fires another error, so close only once.
    let closing = false;
    socket.onerror = () => {
      if (closing) return;
      closing = true;
      socket.close();
    };
    socket.onclose = () => {
      if (this.socket !== socket || this.stopped) return;
      if (!opened) this.retry += 1;
      else this.retry = 1;
      const delay = Math.min(30_000, 1000 * 2 ** this.retry);
      this.retryTimer = setTimeout(() => this.reconnect(), delay);
    };
  }

  private handle(raw: string) {
    let message: { stream?: string; data?: { k?: Record<string, unknown> } };
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    const kline = message.data?.k;
    if (!message.stream || !kline || kline.x !== true) return;
    const candle: SignalCandle = {
      time: Math.floor(Number(kline.t) / 1000),
      open: Number(kline.o),
      high: Number(kline.h),
      low: Number(kline.l),
      close: Number(kline.c),
    };
    if (!Number.isFinite(candle.time) || !Number.isFinite(candle.close)) return;
    this.ingest(message.stream, candle);
  }

  /** Exposed for tests: feed one closed candle for a stream name like `btcusdt@kline_1m`. */
  ingest(name: string, candle: SignalCandle) {
    const buffer = this.buffers.get(name);
    if (!buffer) return;
    const last = buffer[buffer.length - 1];
    if (last && candle.time <= last.time) {
      if (candle.time === last.time) buffer[buffer.length - 1] = candle;
      return;
    }
    buffer.push(candle);
    if (buffer.length > BUFFER_SIZE) buffer.splice(0, buffer.length - BUFFER_SIZE);
    if ((this.evaluated.get(name) ?? -Infinity) >= candle.time) return;
    this.evaluated.set(name, candle.time);
    this.emit(name, signalOnLastCandle(buffer));
  }

  /** Exposed for tests. */
  setBuffer(key: WatchKey, candles: SignalCandle[]) {
    this.buffers.set(keyOf(key), candles.slice());
    const last = candles[candles.length - 1];
    if (last) this.evaluated.set(keyOf(key), last.time);
  }
}
