import { useEffect, useRef, useState } from 'react';
import { MAX_ALERTS, MAX_INSTRUMENTS } from '../constants/market';
import { evaluateAlerts } from '../services/alerts';
import { describeDelivery, dispatchAlert, fetchEmailStatus, requestEmailConfirmation } from '../services/delivery';
import { notifyLocal, setupNotifications } from '../services/notifications';
import { createId, loadAppData, saveAppData } from '../services/storage';
import { AlertCondition, AppData, Instrument, PriceAlert } from '../types/alerts';
import { isDuplicateAlert } from '../utils/alertLogic';
import { formatPrice, formatSymbol } from '../utils/format';
import { isValidDiscordWebhook, isValidEmail, parsePrice } from '../utils/validate';

const CONDITION_LABEL: Record<AlertCondition, string> = {
  crosses_above: 'crossed above',
  crosses_below: 'crossed below',
  reaches: 'reached',
};

export function useAlerts(prices: Record<string, number>) {
  const [data, setData] = useState<AppData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const previousRef = useRef<Record<string, number>>({});
  const dataRef = useRef<AppData | null>(null);
  const pricesRef = useRef(prices);
  pricesRef.current = prices;

  useEffect(() => {
    let cancelled = false;
    loadAppData().then((loaded) => {
      if (cancelled) return;
      dataRef.current = loaded;
      setData(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = (next: AppData, message?: string) => {
    dataRef.current = next;
    setData(next);
    if (message) setNotice(message);
    void saveAppData(next).catch(() => setNotice('Could not save on this device.'));
  };

  useEffect(() => {
    const current = dataRef.current;
    if (!current) return;
    for (const alert of current.alerts) {
      if (previousRef.current[alert.id] != null) continue;
      const price = pricesRef.current[alert.symbol.toUpperCase()];
      if (price != null) previousRef.current[alert.id] = price;
    }
  }, [data]);

  useEffect(() => {
    const current = dataRef.current;
    if (!current) return;
    const evaluation = evaluateAlerts(current.alerts, prices, previousRef.current);
    previousRef.current = evaluation.nextPrevious;
    if (evaluation.triggered.length === 0) return;

    const triggeredIds = new Set(evaluation.triggered.map((tick) => tick.alert.id));
    const nextAlerts = current.alerts.map((alert) =>
      triggeredIds.has(alert.id) ? { ...alert, triggeredAt: Date.now() } : alert,
    );
    const next = { ...current, alerts: nextAlerts };
    dataRef.current = next;
    setData(next);
    void saveAppData(next);

    for (const tick of evaluation.triggered) {
      const title = `${formatSymbol(tick.alert.symbol)} alert`;
      const body = `Price ${CONDITION_LABEL[tick.alert.condition]} ${formatPrice(tick.alert.price)} (now ${formatPrice(tick.price)})`;
      void (async () => {
        try {
          await setupNotifications();
          await notifyLocal(title, body);
        } catch {
          setNotice('Local notification could not be shown.');
        }
        const wantsDiscord = Boolean(current.destinations.discordWebhookUrl);
        const wantsEmail = current.destinations.emailConfirmed;
        if (!wantsDiscord && !wantsEmail) return;
        const delivery = await dispatchAlert({
          deviceId: current.deviceId,
          title,
          body,
          discordWebhookUrl: wantsDiscord ? current.destinations.discordWebhookUrl : undefined,
        });
        const summary = describeDelivery(delivery);
        setData((latest) => {
          if (!latest) return latest;
          const alerts = latest.alerts.map((alert) =>
            alert.id === tick.alert.id ? { ...alert, lastDelivery: summary } : alert,
          );
          const updated = { ...latest, alerts };
          dataRef.current = updated;
          void saveAppData(updated);
          return updated;
        });
        if (!delivery.ok) setNotice(summary);
      })();
    }
  }, [prices]);

  const addInstrument = (instrument: Instrument) => {
    if (!data) return;
    if (data.instruments.some((item) => item.symbol === instrument.symbol)) {
      setNotice(`${instrument.symbol} is already on this chart.`);
      return;
    }
    if (data.instruments.length >= MAX_INSTRUMENTS) {
      setNotice(`This chart already has ${MAX_INSTRUMENTS} instruments.`);
      return;
    }
    persist({ ...data, instruments: [...data.instruments, instrument] });
  };

  const removeInstrument = (symbol: string) => {
    if (!data) return;
    if (data.instruments.length === 1) {
      setNotice('Keep at least one instrument on the chart.');
      return;
    }
    persist({
      ...data,
      instruments: data.instruments.filter((item) => item.symbol !== symbol),
    });
  };

  const save = () => {
    if (!data) return;
    void saveAppData(data)
      .then(() => setNotice('Saved'))
      .catch(() => setNotice('Could not save on this device.'));
  };

  const createAlert = (input: { symbol: string; condition: AlertCondition; priceText: string }) => {
    if (!data) return false;
    const price = parsePrice(input.priceText);
    if (price == null) {
      setNotice('Enter a price above zero.');
      return false;
    }
    if (isDuplicateAlert(data.alerts, { symbol: input.symbol, condition: input.condition, price })) {
      setNotice('That alert already exists.');
      return false;
    }
    if (data.alerts.length >= MAX_ALERTS) {
      setNotice(`You can save up to ${MAX_ALERTS} alerts.`);
      return false;
    }
    const alert: PriceAlert = {
      id: createId(),
      symbol: input.symbol,
      condition: input.condition,
      price,
      enabled: true,
      createdAt: Date.now(),
      triggeredAt: null,
      lastDelivery: null,
    };
    const currentPrice = pricesRef.current[input.symbol.toUpperCase()];
    if (currentPrice != null) previousRef.current[alert.id] = currentPrice;
    persist({ ...data, alerts: [alert, ...data.alerts] }, 'Alert created');
    return true;
  };

  const updateAlert = (id: string, input: { condition: AlertCondition; priceText: string; enabled: boolean }) => {
    if (!data) return false;
    const existing = data.alerts.find((alert) => alert.id === id);
    if (!existing) return false;
    const price = parsePrice(input.priceText);
    if (price == null) {
      setNotice('Enter a price above zero.');
      return false;
    }
    if (isDuplicateAlert(data.alerts, { id, symbol: existing.symbol, condition: input.condition, price })) {
      setNotice('That alert already exists.');
      return false;
    }
    const currentPrice = pricesRef.current[existing.symbol.toUpperCase()];
    if (currentPrice != null) previousRef.current[id] = currentPrice;
    persist({
      ...data,
      alerts: data.alerts.map((alert) =>
        alert.id === id ? { ...alert, condition: input.condition, price, enabled: input.enabled, lastDelivery: null } : alert,
      ),
    });
    return true;
  };

  const toggleAlert = (id: string) => {
    if (!data) return;
    persist({
      ...data,
      alerts: data.alerts.map((alert) => (alert.id === id ? { ...alert, enabled: !alert.enabled } : alert)),
    });
  };

  const deleteAlert = (id: string) => {
    if (!data) return;
    delete previousRef.current[id];
    persist({ ...data, alerts: data.alerts.filter((alert) => alert.id !== id) });
  };

  const sendConfirmation = async (email: string) => {
    if (!data) return;
    if (!isValidEmail(email)) {
      setNotice('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await requestEmailConfirmation(data.deviceId, email);
      setNotice('Confirmation link sent. Open it, then refresh status.');
    } catch (reason: unknown) {
      setNotice(reason instanceof Error ? reason.message : 'Confirmation email was not sent.');
    } finally {
      setBusy(false);
    }
  };

  const refreshEmailStatus = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const status = await fetchEmailStatus(data.deviceId);
      persist({
        ...data,
        destinations: {
          ...data.destinations,
          email: status.email ?? data.destinations.email,
          emailConfirmed: status.confirmed,
        },
      }, status.confirmed ? 'Email confirmed' : 'Email is not confirmed yet.');
    } catch (reason: unknown) {
      setNotice(reason instanceof Error ? reason.message : 'Could not check email status.');
    } finally {
      setBusy(false);
    }
  };

  const saveWebhook = async (url: string) => {
    if (!data) return;
    const webhook = url.trim();
    if (!isValidDiscordWebhook(webhook)) {
      setNotice('Enter a Discord webhook URL from discord.com/api/webhooks.');
      return;
    }
    setBusy(true);
    const delivery = await dispatchAlert({
      deviceId: data.deviceId,
      title: 'GainzAlgo destination test',
      body: 'Discord webhook saved and delivered a test message.',
      discordWebhookUrl: webhook,
    });
    setBusy(false);
    if (delivery.discord !== 'sent') {
      setNotice(delivery.error || 'Discord did not accept the webhook.');
      return;
    }
    persist(
      { ...data, destinations: { ...data.destinations, discordWebhookUrl: webhook } },
      'Discord webhook saved',
    );
  };

  const clearWebhook = () => {
    if (!data) return;
    persist({ ...data, destinations: { ...data.destinations, discordWebhookUrl: '' } }, 'Discord webhook removed');
  };

  return {
    data,
    notice,
    clearNotice: () => setNotice(null),
    busy,
    addInstrument,
    removeInstrument,
    save,
    createAlert,
    updateAlert,
    toggleAlert,
    deleteAlert,
    sendConfirmation,
    refreshEmailStatus,
    saveWebhook,
    clearWebhook,
  };
}
