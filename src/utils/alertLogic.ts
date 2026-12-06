import { AlertCondition, PriceAlert } from '../types/alerts';

export function sideOf(price: number, threshold: number): 'above' | 'below' {
  return price >= threshold ? 'above' : 'below';
}

export function shouldTrigger(
  condition: AlertCondition,
  previous: number | null,
  current: number,
  threshold: number,
): boolean {
  if (previous == null || !Number.isFinite(previous) || !Number.isFinite(current)) return false;
  if (!Number.isFinite(threshold) || threshold <= 0) return false;
  if (previous === current) return false;

  const before = sideOf(previous, threshold);
  const after = sideOf(current, threshold);
  if (before === after) return false;

  if (condition === 'crosses_above') return before === 'below' && after === 'above';
  if (condition === 'crosses_below') return before === 'above' && after === 'below';
  return true;
}

export function isDuplicateAlert(
  alerts: PriceAlert[],
  input: { id?: string; symbol: string; condition: AlertCondition; price: number },
): boolean {
  return alerts.some(
    (alert) =>
      alert.id !== input.id &&
      alert.symbol === input.symbol &&
      alert.condition === input.condition &&
      Math.abs(alert.price - input.price) < 1e-8,
  );
}
