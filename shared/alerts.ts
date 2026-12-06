import type { SignalSide } from './signals';

/** Binance kline intervals that also appear in gainzalgo.com's timeframe picker. */
export const ALERT_TIMEFRAMES = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '1d', '1w', '1M'] as const;
export type AlertTimeframe = (typeof ALERT_TIMEFRAMES)[number];

/** Grouped as in the site's Chart options → Timeframe. */
export const TIMEFRAME_GROUPS: { label: string; items: AlertTimeframe[] }[] = [
  { label: 'Minutes', items: ['1m', '3m', '5m', '15m', '30m'] },
  { label: 'Hours', items: ['1h', '2h', '4h'] },
  { label: 'Days', items: ['1d'] },
  { label: 'Weeks', items: ['1w'] },
  { label: 'Months', items: ['1M'] },
];

/** How the site writes a timeframe: 1m, 1h, 1D, 1W, 1M. */
export function timeframeLabel(timeframe: AlertTimeframe): string {
  if (timeframe === '1d') return '1D';
  if (timeframe === '1w') return '1W';
  return timeframe;
}

/** Which signals an alert watches: "Buy and Sell", "Buy" or "Sell". */
export type AlertDirection = 'both' | 'buy' | 'sell';
export const ALERT_DIRECTIONS: AlertDirection[] = ['both', 'buy', 'sell'];

/**
 * 'phone' is this phone: a push notification when the installed app has push set up, and a notification from the
 * app itself while it is open. It needs no setup, so it is always available.
 */
export type DestinationKind = 'phone' | 'email' | 'discord' | 'webhook';
export const DESTINATION_KINDS: DestinationKind[] = ['phone', 'email', 'discord', 'webhook'];

export type DeliveryOutcome = 'sent' | 'failed' | 'skipped';

export interface AlertRule {
  id: string;
  symbol: string;
  timeframe: AlertTimeframe;
  direction: AlertDirection;
  destinations: DestinationKind[];
  enabled: boolean;
  createdAt: number;
  lastTriggeredAt: number | null;
  /** Candle time of the last signal that fired, so one candle never fires twice. */
  lastSignalTime: number | null;
}

export interface AlertEvent {
  id: string;
  alertId: string;
  symbol: string;
  timeframe: AlertTimeframe;
  side: SignalSide;
  price: number;
  candleTime: number;
  firedAt: number;
  delivery: Partial<Record<DestinationKind, DeliveryOutcome>>;
}

export interface DestinationStatus {
  email: string | null;
  emailConfirmed: boolean;
  /** Masked so the full secret URL never leaves the server again. */
  discord: string | null;
  webhook: string | null;
  push: boolean;
}

export interface AlertInput {
  symbol: string;
  timeframe: AlertTimeframe;
  direction: AlertDirection;
  destinations: DestinationKind[];
}

export type AlertPatch = Partial<Pick<AlertRule, 'timeframe' | 'direction' | 'destinations' | 'enabled'>>;

export const MAX_ALERTS_PER_DEVICE = 50;

export const DIRECTION_LABEL: Record<AlertDirection, string> = {
  both: 'Buy and Sell',
  buy: 'Buy',
  sell: 'Sell',
};

export const DESTINATION_LABEL: Record<DestinationKind, string> = {
  phone: 'Phone',
  email: 'Email',
  discord: 'Discord',
  webhook: 'Webhook',
};

export function directionMatches(direction: AlertDirection, side: SignalSide): boolean {
  return direction === 'both' || direction === side;
}

export function isAlertTimeframe(value: unknown): value is AlertTimeframe {
  return typeof value === 'string' && (ALERT_TIMEFRAMES as readonly string[]).includes(value);
}

export function isAlertDirection(value: unknown): value is AlertDirection {
  return typeof value === 'string' && (ALERT_DIRECTIONS as string[]).includes(value);
}

export function isDestinationKind(value: unknown): value is DestinationKind {
  return typeof value === 'string' && (DESTINATION_KINDS as string[]).includes(value);
}

export function isValidSymbol(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{5,20}$/.test(value);
}

export function formatPair(symbol: string): string {
  if (symbol.endsWith('USDT')) return `${symbol.slice(0, -4)}/USDT`;
  return symbol;
}

export function alertTitle(event: Pick<AlertEvent, 'symbol' | 'timeframe' | 'side'>): string {
  return `${formatPair(event.symbol)} ${event.side.toUpperCase()} signal · ${timeframeLabel(event.timeframe)}`;
}

export function alertBody(event: Pick<AlertEvent, 'price' | 'candleTime'>): string {
  const when = new Date(event.candleTime * 1000).toISOString().replace('T', ' ').slice(0, 16);
  return `Signal on the candle closed ${when} UTC at ${event.price}.`;
}
