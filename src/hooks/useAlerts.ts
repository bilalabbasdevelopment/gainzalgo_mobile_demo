import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { alertBody, alertTitle } from '../../shared/alerts';
import { alertServer, ApiError, apiConfigured } from '../services/api';
import { getPushToken, notifyLocal, setupNotifications } from '../services/notifications';
import type { AlertEvent, AlertInput, AlertPatch, AlertRule, DestinationStatus } from '../types/alerts';

const CACHE_KEY = 'gainzalgo.alerts.v2';
const POLL_MS = 15_000;
const MAX_SEEN = 300;

interface Cache {
  alerts: AlertRule[];
  events: AlertEvent[];
  destinations: DestinationStatus | null;
  seenEventIds: string[];
}

function messageOf(reason: unknown, fallback: string): string {
  return reason instanceof ApiError || reason instanceof Error ? reason.message : fallback;
}

export function useAlerts() {
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [destinations, setDestinations] = useState<DestinationStatus | null>(null);
  const [serverOnline, setServerOnline] = useState<boolean | null>(apiConfigured ? null : false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  // null until the first server load, which marks existing events as already seen.
  const seenRef = useRef<Set<string> | null>(null);

  const takeEvents = useCallback((incoming: AlertEvent[]) => {
    setEvents(incoming);
    if (!seenRef.current) {
      seenRef.current = new Set(incoming.map((event) => event.id));
      return;
    }
    const fresh = incoming.filter((event) => !seenRef.current!.has(event.id));
    if (fresh.length === 0) return;
    for (const event of fresh) seenRef.current.add(event.id);
    const newest = fresh[0];
    setNotice(`${alertTitle(newest)} fired`);
    // Alerts sent to Phone: when the server's push already reached this phone the system showed it;
    // otherwise (Expo Go, push not set up) the app shows the notification itself.
    const forPhone = fresh.filter((event) => event.delivery.phone && event.delivery.phone !== 'sent');
    for (const event of forPhone.slice(0, 3)) void notifyLocal(alertTitle(event), alertBody(event));
  }, []);

  const refresh = useCallback(
    async (full = true) => {
      if (!apiConfigured) return;
      try {
        const [nextAlerts, nextEvents, nextDestinations] = await Promise.all([
          alertServer.listAlerts(),
          alertServer.listEvents(),
          full ? alertServer.destinations() : Promise.resolve(null),
        ]);
        setAlerts(nextAlerts);
        if (nextDestinations) {
          setDestinations(nextDestinations);
        }
        takeEvents(nextEvents);
        setServerOnline(true);
      } catch (reason) {
        setServerOnline(false);
        if (full) setNotice(messageOf(reason, 'Could not reach the alert server.'));
      }
    },
    [takeEvents],
  );

  // Cached copy first so the lists render instantly, then the server.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw && !cancelled) {
          const cache = JSON.parse(raw) as Cache;
          setAlerts(cache.alerts ?? []);
          setEvents(cache.events ?? []);
          setDestinations(cache.destinations ?? null);
          seenRef.current = new Set(cache.seenEventIds ?? []);
        }
      } catch {
        // A bad cache is ignored; the server copy replaces it.
      }
      if (cancelled) return;
      setReady(true);
      await refresh();
      // Ask for notification permission up front: the app's own notifications need it even without push.
      await setupNotifications();
      const token = await getPushToken();
      if (token && !cancelled) {
        try {
          const next = await alertServer.setPushToken(token);
          setDestinations(next);
        } catch {
          // Push stays off; foreground polling still surfaces alerts.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    const cache: Cache = {
      alerts,
      events,
      destinations,
      seenEventIds: [...(seenRef.current ?? [])].slice(-MAX_SEEN),
    };
    void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache)).catch(() => undefined);
  }, [alerts, events, destinations, ready]);

  // Alerts fire on the server; while the app is open, poll so the list and banners stay current.
  useEffect(() => {
    if (!apiConfigured) return undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      timer ??= setInterval(() => void refresh(false), POLL_MS);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    if (AppState.currentState === 'active') start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh(false);
        start();
      } else stop();
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [refresh]);

  async function run<T>(task: () => Promise<T>, fallback: string, success?: string): Promise<T | null> {
    setBusy(true);
    try {
      const value = await task();
      if (success) setNotice(success);
      setServerOnline(true);
      return value;
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 0) setServerOnline(false);
      setNotice(messageOf(reason, fallback));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const createAlert = async (input: AlertInput) => {
    const created = await run(() => alertServer.createAlert(input), 'The alert was not created.', 'Alert created');
    if (created) setAlerts((current) => [...current, created]);
    return Boolean(created);
  };

  /** Saves several edited rows ("Save" on All alerts). Stops at the first failure. */
  const saveAlerts = async (patches: Record<string, AlertPatch>) => {
    const ids = Object.keys(patches);
    if (ids.length === 0) return true;
    const saved = await run(
      async () => {
        const updated: AlertRule[] = [];
        for (const id of ids) updated.push(await alertServer.updateAlert(id, patches[id]));
        return updated;
      },
      'Changes were not saved.',
      'Changes saved',
    );
    if (saved) {
      const byId = new Map(saved.map((alert) => [alert.id, alert]));
      setAlerts((current) => current.map((alert) => byId.get(alert.id) ?? alert));
    }
    return Boolean(saved);
  };

  const deleteAlert = async (id: string) => {
    const done = await run(async () => {
      await alertServer.deleteAlert(id);
      return true;
    }, 'The alert was not deleted.');
    if (done) setAlerts((current) => current.filter((alert) => alert.id !== id));
  };

  const updateDestinations = async (task: () => Promise<DestinationStatus>, fallback: string, success: string) => {
    const next = await run(task, fallback, success);
    if (next) {
      setDestinations(next);
    }
    return Boolean(next);
  };

  return {
    configured: apiConfigured,
    alerts,
    events,
    destinations,
    serverOnline,
    notice,
    busy,
    clearNotice: () => setNotice(null),
    refresh: () => refresh(true),
    createAlert,
    saveAlerts,
    deleteAlert,
    sendEmailConfirmation: (email: string) =>
      run(() => alertServer.sendEmailConfirmation(email), 'The confirmation email was not sent.', 'Confirmation link sent. Open it, then tap Refresh.'),
    removeEmail: () => updateDestinations(alertServer.removeEmail, 'Email was not removed.', 'Email removed'),
    saveDiscord: (url: string) =>
      updateDestinations(() => alertServer.saveDiscord(url.trim()), 'Discord was not added.', 'Discord added; a test message was sent.'),
    removeDiscord: () => updateDestinations(alertServer.removeDiscord, 'Discord was not removed.', 'Discord removed'),
    saveWebhook: (url: string) =>
      updateDestinations(() => alertServer.saveWebhook(url.trim()), 'Webhook was not added.', 'Webhook added; a test request was sent.'),
    removeWebhook: () => updateDestinations(alertServer.removeWebhook, 'Webhook was not removed.', 'Webhook removed'),
  };
}

export type AlertsController = ReturnType<typeof useAlerts>;
