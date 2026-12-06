import cors from 'cors';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  isAlertDirection,
  isAlertTimeframe,
  isDestinationKind,
  isValidSymbol,
  MAX_ALERTS_PER_DEVICE,
  type AlertPatch,
  type DestinationKind,
  type DestinationStatus,
} from '../../shared/alerts';
import {
  checkWebhookUrl,
  isDiscordWebhook,
  isExpoPushToken,
  maskUrl,
  sendDiscord,
  sendEmailDetailed,
  sendWebhook,
  emailConfigured,
} from './delivery';
import type { DeviceRecord, StoredAlert, Store } from './store';
import { REST_BASE } from './watcher';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AppOptions {
  store: Store;
  publicBaseUrl: string;
  /** Checks a symbol exists on the exchange. Injected in tests. */
  symbolExists?: (symbol: string) => Promise<boolean>;
  /** Sends test messages when a destination is added. Injected in tests. */
  testDelivery?: {
    discord: (url: string) => Promise<boolean>;
    webhook: (url: string) => Promise<boolean>;
  };
}

function deviceOf(res: Response): DeviceRecord {
  return res.locals.device as DeviceRecord;
}

async function binanceSymbolExists(symbol: string): Promise<boolean> {
  try {
    const response = await fetch(`${REST_BASE}/api/v3/ticker/price?symbol=${encodeURIComponent(symbol)}`, {
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const defaultTestDelivery = {
  discord: async (url: string) =>
    (await sendDiscord(url, 'GainzAlgo destination added', 'Alerts that send to Discord will arrive in this channel.')) === 'sent',
  webhook: async (url: string) =>
    (await sendWebhook(url, { type: 'gainzalgo.test', message: 'GainzAlgo webhook destination added.' })) === 'sent',
};

export function destinationStatus(device: DeviceRecord): DestinationStatus {
  return {
    email: device.email,
    emailConfirmed: device.emailConfirmed,
    discord: maskUrl(device.discordWebhookUrl),
    webhook: maskUrl(device.webhookUrl),
    push: Boolean(device.pushToken),
  };
}

function configured(device: DeviceRecord, kind: DestinationKind): boolean {
  if (kind === 'phone') return true;
  if (kind === 'email') return device.emailConfirmed && Boolean(device.email);
  if (kind === 'discord') return Boolean(device.discordWebhookUrl);
  return Boolean(device.webhookUrl);
}

function publicAlert(alert: StoredAlert) {
  const { deviceId: _deviceId, ...rest } = alert;
  return rest;
}

export function createApp(options: AppOptions) {
  const { store, publicBaseUrl } = options;
  const symbolExists = options.symbolExists ?? binanceSymbolExists;
  const testDelivery = options.testDelivery ?? defaultTestDelivery;
  const confirmTokens = new Map<string, { deviceId: string; email: string; exp: number }>();
  const hits = new Map<string, number[]>();

  const prune = setInterval(() => {
    const now = Date.now();
    for (const [token, row] of confirmTokens) if (row.exp < now) confirmTokens.delete(token);
    for (const [key, stamps] of hits) {
      const recent = stamps.filter((stamp) => now - stamp < 60_000);
      if (recent.length === 0) hits.delete(key);
      else hits.set(key, recent);
    }
  }, 5 * 60_000);
  prune.unref();

  function allow(key: string, limit: number): boolean {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < 60_000);
    const ok = recent.length < limit;
    if (ok) recent.push(now);
    hits.set(key, recent);
    return ok;
  }

  function limit(name: string, perMinute: number) {
    return (req: Request, res: Response, next: NextFunction) => {
      const who = (res.locals.device as DeviceRecord | undefined)?.id ?? req.ip ?? 'unknown';
      if (!allow(`${name}:${who}`, perMinute)) {
        res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' });
        return;
      }
      next();
    };
  }

  function auth(req: Request, res: Response, next: NextFunction) {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer ([0-9a-f-]{36}):([0-9a-f]{64})$/i.exec(header);
    const device = match ? store.authenticate(match[1], match[2]) : null;
    if (!device) {
      res.status(401).json({ error: 'This device is not registered with the alert server.' });
      return;
    }
    res.locals.device = device;
    next();
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors());
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, emailConfigured: emailConfigured() });
  });

  app.post('/api/devices', limit('register', 10), (_req, res) => {
    const { device, token } = store.createDevice();
    res.status(201).json({ deviceId: device.id, token });
  });

  // Opened from the email; no device auth, the single-use token is the proof.
  app.get('/api/email/confirm/:token', (req, res) => {
    const row = confirmTokens.get(req.params.token);
    if (!row || row.exp < Date.now()) {
      res.status(400).type('html').send('<p>This confirmation link is invalid or expired.</p>');
      return;
    }
    confirmTokens.delete(req.params.token);
    store.updateDevice(row.deviceId, { email: row.email, emailConfirmed: true });
    res.type('html').send('<p>Email confirmed. Return to the app; alerts can now be sent to this address.</p>');
  });

  const api = express.Router();
  api.use(auth);

  api.get('/destinations', (req, res) => {
    res.json(destinationStatus(deviceOf(res)));
  });

  api.post('/destinations/email', limit('email', 5), async (req, res) => {
    const device = deviceOf(res);
    const email = String(req.body?.email ?? '').trim();
    if (!EMAIL.test(email) || email.length > 254) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (!emailConfigured()) {
      res.status(503).json({ error: 'Email delivery is not configured on the server.' });
      return;
    }
    const token = crypto.randomBytes(24).toString('hex');
    confirmTokens.set(token, { deviceId: device.id, email, exp: Date.now() + 60 * 60 * 1000 });
    const link = `${publicBaseUrl}/api/email/confirm/${token}`;
    const { outcome, reason } = await sendEmailDetailed(
      email,
      'Confirm your GainzAlgo alert email',
      `Open this link to receive GainzAlgo alerts at ${email}:\n\n${link}\n\nThe link expires in one hour.`,
    );
    if (outcome !== 'sent') {
      confirmTokens.delete(token);
      res.status(502).json({ error: reason ?? 'The confirmation email could not be sent.' });
      return;
    }
    res.json({ ok: true });
  });

  api.delete('/destinations/email', (req, res) => {
    const device = store.updateDevice(deviceOf(res).id, { email: null, emailConfirmed: false })!;
    res.json(destinationStatus(device));
  });

  api.put('/destinations/discord', limit('destination', 10), async (req, res) => {
    const url = String(req.body?.url ?? '').trim();
    if (!isDiscordWebhook(url)) {
      res.status(400).json({ error: 'Enter a Discord webhook URL from discord.com/api/webhooks.' });
      return;
    }
    if (!(await testDelivery.discord(url))) {
      res.status(502).json({ error: 'Discord did not accept a test message on that webhook.' });
      return;
    }
    const device = store.updateDevice(deviceOf(res).id, { discordWebhookUrl: url })!;
    res.json(destinationStatus(device));
  });

  api.delete('/destinations/discord', (req, res) => {
    const device = store.updateDevice(deviceOf(res).id, { discordWebhookUrl: null })!;
    res.json(destinationStatus(device));
  });

  api.put('/destinations/webhook', limit('destination', 10), async (req, res) => {
    const url = String(req.body?.url ?? '').trim();
    const problem = url.length > 2048 ? 'That webhook URL is too long.' : await checkWebhookUrl(url);
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }
    if (!(await testDelivery.webhook(url))) {
      res.status(502).json({ error: 'The webhook did not accept a test message (expected a 2xx response).' });
      return;
    }
    const device = store.updateDevice(deviceOf(res).id, { webhookUrl: url })!;
    res.json(destinationStatus(device));
  });

  api.delete('/destinations/webhook', (req, res) => {
    const device = store.updateDevice(deviceOf(res).id, { webhookUrl: null })!;
    res.json(destinationStatus(device));
  });

  api.put('/destinations/push', (req, res) => {
    const raw = req.body?.token;
    const token = raw == null ? null : String(raw);
    if (token !== null && !isExpoPushToken(token)) {
      res.status(400).json({ error: 'Not an Expo push token.' });
      return;
    }
    const device = store.updateDevice(deviceOf(res).id, { pushToken: token })!;
    res.json(destinationStatus(device));
  });

  api.get('/alerts', (req, res) => {
    res.json({ alerts: store.listAlerts(deviceOf(res).id).map(publicAlert) });
  });

  function readDestinations(value: unknown, device: DeviceRecord): DestinationKind[] | string {
    if (!Array.isArray(value) || value.length === 0) return 'Turn on at least one destination under Send to.';
    const kinds = [...new Set(value)];
    if (!kinds.every(isDestinationKind)) return 'Unknown destination.';
    const missing = kinds.find((kind) => !configured(device, kind));
    if (missing) return `Set up ${missing} in Destinations first.`;
    return kinds;
  }

  api.post('/alerts', limit('alerts', 30), async (req, res) => {
    const device = deviceOf(res);
    const { symbol, timeframe, direction } = req.body ?? {};
    if (!isValidSymbol(symbol) || !isAlertTimeframe(timeframe) || !isAlertDirection(direction)) {
      res.status(400).json({ error: 'Choose an instrument, timeframe and signals.' });
      return;
    }
    const destinations = readDestinations(req.body?.destinations, device);
    if (typeof destinations === 'string') {
      res.status(400).json({ error: destinations });
      return;
    }
    const existing = store.listAlerts(device.id);
    if (existing.length >= MAX_ALERTS_PER_DEVICE) {
      res.status(400).json({ error: `You can keep up to ${MAX_ALERTS_PER_DEVICE} alerts.` });
      return;
    }
    if (existing.some((alert) => alert.symbol === symbol && alert.timeframe === timeframe && alert.direction === direction)) {
      res.status(409).json({ error: 'An alert with that timeframe and signals already exists for this instrument.' });
      return;
    }
    if (!(await symbolExists(symbol))) {
      res.status(400).json({ error: `${symbol} is not a market the data provider knows.` });
      return;
    }
    const alert: StoredAlert = {
      id: crypto.randomUUID(),
      deviceId: device.id,
      symbol,
      timeframe,
      direction,
      destinations,
      enabled: true,
      createdAt: Date.now(),
      lastTriggeredAt: null,
      lastSignalTime: null,
    };
    store.addAlert(alert);
    res.status(201).json({ alert: publicAlert(alert) });
  });

  api.patch('/alerts/:id', (req, res) => {
    const device = deviceOf(res);
    const current = store.getAlert(device.id, req.params.id);
    if (!current) {
      res.status(404).json({ error: 'That alert no longer exists.' });
      return;
    }
    const patch: AlertPatch = {};
    const body = req.body ?? {};
    if (body.timeframe !== undefined) {
      if (!isAlertTimeframe(body.timeframe)) return void res.status(400).json({ error: 'Unknown timeframe.' });
      patch.timeframe = body.timeframe;
    }
    if (body.direction !== undefined) {
      if (!isAlertDirection(body.direction)) return void res.status(400).json({ error: 'Unknown signals choice.' });
      patch.direction = body.direction;
    }
    if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
    if (body.destinations !== undefined) {
      const destinations = readDestinations(body.destinations, device);
      if (typeof destinations === 'string') return void res.status(400).json({ error: destinations });
      patch.destinations = destinations;
    }
    const next = { ...current, ...patch };
    const clash = store
      .listAlerts(device.id)
      .some(
        (alert) =>
          alert.id !== current.id &&
          alert.symbol === next.symbol &&
          alert.timeframe === next.timeframe &&
          alert.direction === next.direction,
      );
    if (clash) {
      res.status(409).json({ error: 'An alert with that timeframe and signals already exists for this instrument.' });
      return;
    }
    const updated = store.updateAlert(device.id, current.id, patch)!;
    res.json({ alert: publicAlert(updated) });
  });

  api.delete('/alerts/:id', (req, res) => {
    const removed = store.deleteAlert(deviceOf(res).id, req.params.id);
    res.status(removed ? 204 : 404).end();
  });

  api.get('/events', (req, res) => {
    const limitParam = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const events = store.listEvents(deviceOf(res).id, limitParam).map(({ deviceId: _d, ...event }) => event);
    res.json({ events });
  });

  app.use('/api', api);

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (error as { status?: number })?.status;
    if (status === 400 || status === 413) {
      res.status(status).json({ error: 'The request body could not be read.' });
      return;
    }
    console.error(error);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}
