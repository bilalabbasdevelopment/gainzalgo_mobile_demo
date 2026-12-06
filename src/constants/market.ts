export { ALERT_TIMEFRAMES as TIMEFRAMES } from '../../shared/alerts';

export const CHART_SYMBOL = 'BTCUSDT';
export const CHART_LABEL = 'BTC/USDT';

/** Binance's market-data-only hosts. Unlike api.binance.com they are not geo-blocked in the US. */
export const BINANCE_REST = 'https://data-api.binance.vision';
export const BINANCE_STREAM = 'wss://data-stream.binance.vision';

/** Binance's maximum per request; gives Replay as much history as possible. */
export const KLINE_LIMIT = 1000;

export const REPLAY_SPEEDS = [1, 2, 3, 5, 10] as const;

/** What the indicator pill and alert title call the signal source; the site shows "GainzAlgo V2 Alpha". */
export const SIGNALS_LABEL = 'EMA 9/21 Signals';
