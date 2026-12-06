import crypto from 'node:crypto';
import { alertBody, alertTitle, directionMatches, formatPair, type AlertEvent, type DeliveryOutcome } from '../../shared/alerts';
import type { Signal } from '../../shared/signals';
import * as delivery from './delivery';
import type { Store, StoredEvent } from './store';
import type { WatchKey } from './watcher';

export interface DeliveryDeps {
  sendEmail: (to: string, subject: string, text: string) => Promise<DeliveryOutcome>;
  sendDiscord: (url: string, title: string, body: string) => Promise<DeliveryOutcome>;
  sendWebhook: (url: string, payload: Record<string, unknown>) => Promise<DeliveryOutcome>;
  sendPush: (token: string, title: string, body: string, data: Record<string, unknown>) => Promise<DeliveryOutcome>;
}

export const defaultDeliveryDeps: DeliveryDeps = {
  sendEmail: delivery.sendEmail,
  sendDiscord: delivery.sendDiscord,
  sendWebhook: delivery.sendWebhook,
  sendPush: delivery.sendPush,
};

/** Every (symbol, timeframe) that at least one enabled alert is watching. */
export function watchKeys(store: Store): WatchKey[] {
  return store
    .listAlerts()
    .filter((alert) => alert.enabled)
    .map((alert) => ({ symbol: alert.symbol, timeframe: alert.timeframe }));
}

/** Deliver a closed-candle signal to every matching enabled alert. */
export async function fireSignal(
  store: Store,
  key: WatchKey,
  signal: Signal,
  deps: DeliveryDeps = defaultDeliveryDeps,
): Promise<StoredEvent[]> {
  const matching = store
    .listAlerts()
    .filter(
      (alert) =>
        alert.enabled &&
        alert.symbol === key.symbol &&
        alert.timeframe === key.timeframe &&
        directionMatches(alert.direction, signal.side) &&
        alert.lastSignalTime !== signal.time,
    );

  const events: StoredEvent[] = [];
  for (const alert of matching) {
    const device = store.getDevice(alert.deviceId);
    if (!device) continue;
    const firedAt = Date.now();
    store.markFired(alert.id, firedAt, signal.time);

    const base: Omit<AlertEvent, 'delivery'> = {
      id: crypto.randomUUID(),
      alertId: alert.id,
      symbol: alert.symbol,
      timeframe: alert.timeframe,
      side: signal.side,
      price: signal.price,
      candleTime: signal.time,
      firedAt,
    };
    const title = alertTitle(base);
    const body = alertBody(base);
    const jobs: Promise<void>[] = [];
    const result: AlertEvent['delivery'] = {};

    if (alert.destinations.includes('email')) {
      if (device.emailConfirmed && device.email) {
        jobs.push(deps.sendEmail(device.email, title, body).then((outcome) => void (result.email = outcome)));
      } else result.email = 'skipped';
    }
    if (alert.destinations.includes('discord')) {
      if (device.discordWebhookUrl) {
        jobs.push(deps.sendDiscord(device.discordWebhookUrl, title, body).then((outcome) => void (result.discord = outcome)));
      } else result.discord = 'skipped';
    }
    if (alert.destinations.includes('webhook')) {
      if (device.webhookUrl) {
        const payload = {
          type: 'gainzalgo.alert',
          alertId: alert.id,
          symbol: alert.symbol,
          pair: formatPair(alert.symbol),
          timeframe: alert.timeframe,
          signal: signal.side.toUpperCase(),
          price: signal.price,
          candleTime: signal.time,
          firedAt,
        };
        jobs.push(deps.sendWebhook(device.webhookUrl, payload).then((outcome) => void (result.webhook = outcome)));
      } else result.webhook = 'skipped';
    }
    if (alert.destinations.includes('phone')) {
      if (device.pushToken) {
        jobs.push(
          deps
            .sendPush(device.pushToken, title, body, { alertId: alert.id, eventId: base.id })
            .then((outcome) => void (result.phone = outcome)),
        );
      } else {
        // No push on this phone (Expo Go, or notifications not allowed): the open app shows it from the event list.
        result.phone = 'skipped';
      }
    }

    await Promise.all(jobs);
    const event: StoredEvent = { ...base, delivery: result, deviceId: device.id };
    store.addEvent(event);
    events.push(event);
  }
  return events;
}
