import { Candle } from '../types/market';

export type TradeSide = 'buy' | 'sell';
export type ExitReason = 'manual' | 'take_profit' | 'stop_loss';

export interface OrderInput {
  side: TradeSide;
  size: number;
  entryPrice: number;
  takeProfit: number | null;
  stopLoss: number | null;
}

export interface Position extends OrderInput {
  entryTime: number;
}

export interface TradeResult {
  side: TradeSide;
  size: number;
  entryPrice: number;
  exitPrice: number;
  entryTime: number;
  exitTime: number;
  pnl: number;
  pnlPercent: number;
  reason: ExitReason;
}

/** Returns a message explaining what is wrong with the order, or null when it is valid. */
export function validateOrder(order: OrderInput): string | null {
  if (!Number.isFinite(order.size) || order.size <= 0) return 'Enter a size above zero.';
  if (!Number.isFinite(order.entryPrice) || order.entryPrice <= 0) return 'There is no price to enter at yet.';
  const { side, entryPrice, takeProfit, stopLoss } = order;
  if (takeProfit != null) {
    if (!Number.isFinite(takeProfit) || takeProfit <= 0) return 'Enter a take-profit price above zero.';
    if (side === 'buy' && takeProfit <= entryPrice) return 'For a Buy, TP must be above the entry price.';
    if (side === 'sell' && takeProfit >= entryPrice) return 'For a Sell, TP must be below the entry price.';
  }
  if (stopLoss != null) {
    if (!Number.isFinite(stopLoss) || stopLoss <= 0) return 'Enter a stop-loss price above zero.';
    if (side === 'buy' && stopLoss >= entryPrice) return 'For a Buy, SL must be below the entry price.';
    if (side === 'sell' && stopLoss <= entryPrice) return 'For a Sell, SL must be above the entry price.';
  }
  return null;
}

export function openPosition(order: OrderInput, entryTime: number): Position {
  return { ...order, entryTime };
}

export function pnlAt(position: Pick<Position, 'side' | 'size' | 'entryPrice'>, price: number): number {
  const direction = position.side === 'buy' ? 1 : -1;
  return (price - position.entryPrice) * position.size * direction;
}

export function pnlPercentAt(position: Pick<Position, 'side' | 'entryPrice'>, price: number): number {
  const direction = position.side === 'buy' ? 1 : -1;
  return ((price - position.entryPrice) / position.entryPrice) * 100 * direction;
}

/**
 * Checks whether a newly revealed candle reaches the position's TP or SL.
 * When one candle spans both, the stop-loss is assumed to fill first; candles
 * do not say which came first, so this is the conservative reading.
 */
export function checkExit(position: Position, candle: Candle): { price: number; reason: ExitReason } | null {
  if (candle.time <= position.entryTime) return null;
  const { side, takeProfit, stopLoss } = position;
  const slHit = stopLoss != null && (side === 'buy' ? candle.low <= stopLoss : candle.high >= stopLoss);
  const tpHit = takeProfit != null && (side === 'buy' ? candle.high >= takeProfit : candle.low <= takeProfit);
  if (slHit) {
    // A gap through the stop fills at the open, not at the stop price.
    const gapped = side === 'buy' ? candle.open < stopLoss! : candle.open > stopLoss!;
    return { price: gapped ? candle.open : stopLoss!, reason: 'stop_loss' };
  }
  if (tpHit) {
    const gapped = side === 'buy' ? candle.open > takeProfit! : candle.open < takeProfit!;
    return { price: gapped ? candle.open : takeProfit!, reason: 'take_profit' };
  }
  return null;
}

export function closePosition(position: Position, exitPrice: number, exitTime: number, reason: ExitReason): TradeResult {
  return {
    side: position.side,
    size: position.size,
    entryPrice: position.entryPrice,
    exitPrice,
    entryTime: position.entryTime,
    exitTime,
    pnl: pnlAt(position, exitPrice),
    pnlPercent: pnlPercentAt(position, exitPrice),
    reason,
  };
}
