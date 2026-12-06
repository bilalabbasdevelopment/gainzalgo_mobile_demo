import { BINANCE_REST, CHART_SYMBOL, KLINE_LIMIT } from '../constants/market';
import { Candle, Timeframe } from '../types/market';

export interface ExchangeSymbol {
  symbol: string;
  base: string;
  quote: string;
}

let symbolCache: ExchangeSymbol[] | null = null;

function mapKline(row: unknown[]): Candle {
  return {
    time: Math.floor(Number(row[0]) / 1000),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
  };
}

export async function fetchKlines(
  symbol: string = CHART_SYMBOL,
  interval: Timeframe,
  limit: number = KLINE_LIMIT,
): Promise<Candle[]> {
  const url = `${BINANCE_REST}/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Historical candles failed (${response.status})`);
  }
  const rows = (await response.json()) as unknown[][];
  return rows.map(mapKline).filter((candle) => Number.isFinite(candle.time) && candle.time > 0);
}

/** Candles of `interval` from `startSec` up to (not including) `endSec`; used to replay a bar as it formed. */
export async function fetchKlinesBetween(
  symbol: string,
  interval: Timeframe,
  startSec: number,
  endSec: number,
): Promise<Candle[]> {
  const url =
    `${BINANCE_REST}/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}` +
    `&startTime=${startSec * 1000}&endTime=${endSec * 1000 - 1}&limit=1000`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Intrabar candles failed (${response.status})`);
  }
  const rows = (await response.json()) as unknown[][];
  return rows.map(mapKline).filter((candle) => candle.time >= startSec && candle.time < endSec);
}

export async function fetch24hChange(symbol: string = CHART_SYMBOL): Promise<{ price: number; changePercent: number }> {
  const response = await fetch(`${BINANCE_REST}/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`);
  if (!response.ok) {
    throw new Error(`Ticker failed (${response.status})`);
  }
  const body = (await response.json()) as { lastPrice: string; priceChangePercent: string };
  return { price: Number(body.lastPrice), changePercent: Number(body.priceChangePercent) };
}

export async function searchUsdtSymbols(query: string): Promise<ExchangeSymbol[]> {
  const trimmed = query.trim().toUpperCase().replace('/', '');
  if (trimmed.length < 1) return [];
  if (!symbolCache) {
    const response = await fetch(`${BINANCE_REST}/api/v3/exchangeInfo?permissions=SPOT`);
    if (!response.ok) throw new Error(`Symbol search failed (${response.status})`);
    const body = (await response.json()) as {
      symbols: { symbol: string; baseAsset: string; quoteAsset: string; status: string }[];
    };
    symbolCache = body.symbols
      .filter((item) => item.status === 'TRADING' && item.quoteAsset === 'USDT')
      .map((item) => ({ symbol: item.symbol, base: item.baseAsset, quote: item.quoteAsset }));
  }
  const startsWith = symbolCache.filter((item) => item.base.startsWith(trimmed) || item.symbol.startsWith(trimmed));
  const contains = symbolCache.filter((item) => !startsWith.includes(item) && item.symbol.includes(trimmed));
  return [...startsWith, ...contains].slice(0, 8);
}
