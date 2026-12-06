import { PriceAlert } from '../types/alerts';
import { shouldTrigger } from '../utils/alertLogic';

export interface AlertTick {
  alert: PriceAlert;
  price: number;
}

export function evaluateAlerts(
  alerts: PriceAlert[],
  prices: Record<string, number>,
  previous: Record<string, number>,
): { nextPrevious: Record<string, number>; triggered: AlertTick[] } {
  const nextPrevious = { ...previous };
  const triggered: AlertTick[] = [];

  for (const alert of alerts) {
    if (!alert.enabled) continue;
    const price = prices[alert.symbol.toUpperCase()];
    if (price == null || !Number.isFinite(price)) continue;
    const prior = nextPrevious[alert.id];
    nextPrevious[alert.id] = price;
    if (prior == null) continue;
    if (shouldTrigger(alert.condition, prior, price, alert.price)) {
      triggered.push({ alert, price });
    }
  }

  return { nextPrevious, triggered };
}
