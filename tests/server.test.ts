import assert from 'node:assert/strict';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { DeliveryOutcome } from '../shared/alerts';
import type { SignalCandle } from '../shared/signals';
import { createApp } from '../backend/src/app';
import { checkWebhookUrl, sendDiscord } from '../backend/src/delivery';
import { fireSignal, watchKeys, type DeliveryDeps } from '../backend/src/engine';
import { Store } from '../backend/src/store';
import { SignalWatcher } from '../backend/src/watcher';

const DISCORD = 'https://discord.com/api/webhooks/123/abc_DEF-456';

async function withServer(store: Store, run: (call: Caller) => Promise<void>) {
  const app = createApp({
    store,
    publicBaseUrl: 'http://test',
    symbolExists: async (symbol) => symbol !== 'NOPEUSDT',
    testDelivery: { discord: async () => true, webhook: async () => true },
  });
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    await run(makeCaller(base));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

type Caller = ReturnType<typeof makeCaller>;

function makeCaller(base: string) {
  let auth = '';
  return {
    async register() {
      const response = await fetch(`${base}/api/devices`, { method: 'POST' });
      assert.equal(response.status, 201);
      const body = (await response.json()) as { deviceId: string; token: string };
      auth = `Bearer ${body.deviceId}:${body.token}`;
      return body;
    },
    async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const response = await fetch(`${base}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? JSON.parse(text) : null };
    },
  };
}

test('every alert route needs a registered device', async () => {
  await withServer(new Store(null), async (api) => {
    assert.equal((await api.call('GET', '/alerts')).status, 401);
    assert.equal((await api.call('GET', '/alerts', undefined, { Authorization: `Bearer ${crypto.randomUUID()}:${'0'.repeat(64)}` })).status, 401);
    await api.register();
    assert.equal((await api.call('GET', '/alerts')).status, 200);
  });
});

test('alerts need a set-up destination, reject duplicates, and edit only what changed', async () => {
  await withServer(new Store(null), async (api) => {
    await api.register();
    const input = { symbol: 'BTCUSDT', timeframe: '1h', direction: 'both', destinations: ['discord'] };

    const noDestination = await api.call('POST', '/alerts', { ...input, destinations: [] });
    assert.equal(noDestination.status, 400);
    const notSetUp = await api.call('POST', '/alerts', input);
    assert.equal(notSetUp.status, 400);
    assert.match(notSetUp.body.error, /Set up discord/);

    const added = await api.call('PUT', '/destinations/discord', { url: DISCORD });
    assert.equal(added.status, 200);
    assert.equal(added.body.discord.includes('abc_DEF-456'), false, 'webhook URL is masked');

    const created = await api.call('POST', '/alerts', input);
    assert.equal(created.status, 201);
    assert.equal(created.body.alert.enabled, true);
    assert.equal(created.body.alert.deviceId, undefined);
    assert.equal((await api.call('POST', '/alerts', input)).status, 409);
    assert.equal((await api.call('POST', '/alerts', { ...input, symbol: 'NOPEUSDT' })).status, 400);

    const id = created.body.alert.id;
    const paused = await api.call('PATCH', `/alerts/${id}`, { enabled: false });
    assert.equal(paused.body.alert.enabled, false);
    const retimed = await api.call('PATCH', `/alerts/${id}`, { timeframe: '4h' });
    assert.equal(retimed.body.alert.enabled, false, 'editing does not switch a paused alert back on');
    assert.equal(retimed.body.alert.timeframe, '4h');

    assert.equal((await api.call('DELETE', `/alerts/${id}`)).status, 204);
    assert.deepEqual((await api.call('GET', '/alerts')).body.alerts, []);
  });
});

test('email confirmation fails closed without SMTP', async (t) => {
  const saved = { host: process.env.SMTP_HOST, from: process.env.SMTP_FROM };
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_FROM;
  t.after(() => {
    if (saved.host !== undefined) process.env.SMTP_HOST = saved.host;
    if (saved.from !== undefined) process.env.SMTP_FROM = saved.from;
  });
  await withServer(new Store(null), async (api) => {
    await api.register();
    assert.equal((await api.call('POST', '/destinations/email', { email: 'bad' })).status, 400);
    assert.equal((await api.call('POST', '/destinations/email', { email: 'trader@example.com' })).status, 503);
  });
});

test('webhook destinations must be public https', async () => {
  assert.match((await checkWebhookUrl('http://example.com/hook'))!, /https/);
  assert.match((await checkWebhookUrl('https://localhost/hook'))!, /public/);
  assert.match((await checkWebhookUrl('https://127.0.0.1/hook'))!, /public/);
  assert.match((await checkWebhookUrl('https://10.1.2.3/hook'))!, /public/);
  assert.match((await checkWebhookUrl('https://[::1]/hook'))!, /public/);
  assert.match((await checkWebhookUrl('https://169.254.169.254/latest'))!, /public/);
  assert.match((await checkWebhookUrl('https://user:pw@example.com/'))!, /username/);
  assert.equal(await checkWebhookUrl('https://8.8.8.8/hook'), null);
});

test('discord posts cannot ping @everyone', async () => {
  let received: Record<string, unknown> | null = null;
  const server = createServer((req: IncomingMessage, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      received = JSON.parse(raw);
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    assert.equal(await sendDiscord(url, 'title', '@everyone'), 'sent');
    assert.deepEqual(received!.allowed_mentions, { parse: [] });
  } finally {
    server.close();
  }
});

function seedDevice(store: Store, patch: Parameters<Store['updateDevice']>[1]) {
  const { device } = store.createDevice();
  store.updateDevice(device.id, patch);
  return device.id;
}

function addAlert(store: Store, deviceId: string, overrides: Partial<Parameters<Store['addAlert']>[0]> = {}) {
  const alert = {
    id: crypto.randomUUID(),
    deviceId,
    symbol: 'BTCUSDT',
    timeframe: '1h' as const,
    direction: 'both' as const,
    destinations: ['phone' as const, 'discord' as const, 'webhook' as const, 'email' as const],
    enabled: true,
    createdAt: Date.now(),
    lastTriggeredAt: null,
    lastSignalTime: null,
    ...overrides,
  };
  store.addAlert(alert);
  return alert;
}

test('a signal fires matching enabled alerts once per candle to every destination', async () => {
  const store = new Store(null);
  const deviceId = seedDevice(store, {
    discordWebhookUrl: DISCORD,
    webhookUrl: 'https://example.com/hook',
    pushToken: 'ExponentPushToken[abc]',
  });
  const both = addAlert(store, deviceId);
  addAlert(store, deviceId, { direction: 'sell' });
  addAlert(store, deviceId, { timeframe: '4h' });
  addAlert(store, deviceId, { enabled: false, direction: 'buy' });

  const calls: string[] = [];
  const outcome = (name: string, result: DeliveryOutcome = 'sent') => async () => {
    calls.push(name);
    return result;
  };
  const deps: DeliveryDeps = {
    sendEmail: outcome('email'),
    sendDiscord: outcome('discord'),
    sendWebhook: outcome('webhook', 'failed'),
    sendPush: outcome('push'),
  };

  const events = await fireSignal(store, { symbol: 'BTCUSDT', timeframe: '1h' }, { time: 3600, side: 'buy', price: 100 }, deps);
  assert.equal(events.length, 1, 'only the 1h buy-or-both enabled alert matches');
  assert.equal(events[0].alertId, both.id);
  assert.deepEqual(events[0].delivery, { email: 'skipped', discord: 'sent', webhook: 'failed', phone: 'sent' });
  assert.deepEqual(calls.sort(), ['discord', 'push', 'webhook']);
  assert.equal(store.getAlert(deviceId, both.id)!.lastSignalTime, 3600);

  const again = await fireSignal(store, { symbol: 'BTCUSDT', timeframe: '1h' }, { time: 3600, side: 'buy', price: 100 }, deps);
  assert.equal(again.length, 0, 'the same candle never fires twice');
  assert.equal(store.listEvents(deviceId).length, 1);

  assert.deepEqual(
    watchKeys(store).map((key) => `${key.symbol}:${key.timeframe}`).sort(),
    ['BTCUSDT:1h', 'BTCUSDT:1h', 'BTCUSDT:4h'],
  );
});

test('the watcher reports a signal when the candle that prints it closes', () => {
  const seen: string[] = [];
  const watcher = new SignalWatcher((key, signal) => {
    seen.push(`${key.symbol}:${key.timeframe}:${signal.side}:${signal.time}`);
  });
  const falling: SignalCandle[] = Array.from({ length: 40 }, (_, i) => ({
    time: i * 60,
    open: 200 - i,
    high: 200 - i,
    low: 200 - i,
    close: 200 - i,
  }));
  watcher.setBuffer({ symbol: 'BTCUSDT', timeframe: '1m' }, falling);
  for (let i = 0; i < 20; i += 1) {
    const close = 160 + i * 4;
    watcher.ingest('btcusdt@kline_1m', { time: (40 + i) * 60, open: close, high: close, low: close, close });
  }
  assert.equal(seen.length, 1);
  assert.match(seen[0], /^BTCUSDT:1m:buy:\d+$/);
  watcher.ingest('btcusdt@kline_1m', { time: 0, open: 1, high: 1, low: 1, close: 1 });
  assert.equal(seen.length, 1, 'old candles are ignored');
  watcher.stop();
});

test('a signal printed while the stream was down still fires after the reconnect backfill', () => {
  const seen: number[] = [];
  const watcher = new SignalWatcher((_key, signal) => {
    seen.push(signal.time);
  });
  const name = 'btcusdt@kline_1m';
  const bar = (i: number, close: number): SignalCandle => ({ time: i * 60, open: close, high: close, low: close, close });
  const falling = Array.from({ length: 40 }, (_, i) => bar(i, 200 - i));
  watcher.absorb(name, falling, false);
  assert.equal(seen.length, 0, 'the first seed is history and never fires');

  // Socket was down for 20 bars; the REST backfill contains the bullish cross.
  const outage = Array.from({ length: 20 }, (_, i) => bar(40 + i, 160 + i * 4));
  watcher.absorb(name, [...falling, ...outage], true);
  assert.equal(seen.length, 1);
  assert.ok(seen[0] >= 40 * 60);

  watcher.absorb(name, [...falling, ...outage], true);
  assert.equal(seen.length, 1, 'a second backfill of the same bars does not fire again');
  watcher.ingest(name, outage[outage.length - 1]);
  assert.equal(seen.length, 1, 'a late socket frame for an evaluated bar does not fire again');
  watcher.stop();
});

test('changing alerts while the stream is still connecting does not crash the server', (t) => {
  // Node's WebSocket fires `error` from close() while still connecting; the old handler closed again, forever.
  const sockets: FakeSocket[] = [];
  class FakeSocket {
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(readonly url: string) {
      sockets.push(this);
    }
    close() {
      if (this.readyState === 3) return;
      // Like undici: still "connecting" while the error fires.
      if (this.readyState === 0) this.onerror?.();
      this.readyState = 3;
      this.onclose?.();
    }
  }
  const OriginalSocket = globalThis.WebSocket;
  const originalFetch = globalThis.fetch;
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  globalThis.fetch = (async () => new Response('[]')) as typeof fetch;
  t.after(() => {
    globalThis.WebSocket = OriginalSocket;
    globalThis.fetch = originalFetch;
  });

  const watcher = new SignalWatcher(() => {});
  watcher.setKeys([{ symbol: 'BTCUSDT', timeframe: '1m' }]);
  watcher.setKeys([
    { symbol: 'BTCUSDT', timeframe: '1m' },
    { symbol: 'BTCUSDT', timeframe: '3m' },
  ]);
  assert.equal(sockets.length, 2, 'the new key set opens one new stream');
  assert.match(sockets[1].url, /btcusdt@kline_1m\/btcusdt@kline_3m$/);

  // A connection that fails on its own closes once and schedules a retry.
  sockets[1].onerror?.();
  watcher.stop();
});

test('Phone needs no setup, so an alert can go only to the phone', async () => {
  await withServer(new Store(null), async (api) => {
    await api.register();
    const created = await api.call('POST', '/alerts', {
      symbol: 'BTCUSDT',
      timeframe: '1m',
      direction: 'both',
      destinations: ['phone'],
    });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body.alert.destinations, ['phone']);
  });
});

test('Phone pushes only when the alert asks for it and the phone has push; otherwise the app shows it', async () => {
  const store = new Store(null);
  const pushed: string[] = [];
  const deps: DeliveryDeps = {
    sendEmail: async () => 'sent',
    sendDiscord: async () => 'sent',
    sendWebhook: async () => 'sent',
    sendPush: async (token) => {
      pushed.push(token);
      return 'sent';
    },
  };
  const key = { symbol: 'BTCUSDT', timeframe: '1h' as const };

  // No push token (Expo Go): recorded as skipped so the open app notifies itself.
  const noPush = seedDevice(store, {});
  addAlert(store, noPush, { destinations: ['phone'] });
  let events = await fireSignal(store, key, { time: 3600, side: 'buy', price: 100 }, deps);
  assert.deepEqual(events[0].delivery, { phone: 'skipped' });
  assert.equal(pushed.length, 0);

  // A push token, but the alert only goes to Discord: no push.
  const store2 = new Store(null);
  const withPush = seedDevice(store2, { pushToken: 'ExponentPushToken[xyz]', discordWebhookUrl: DISCORD });
  addAlert(store2, withPush, { destinations: ['discord'] });
  events = await fireSignal(store2, key, { time: 3600, side: 'buy', price: 100 }, deps);
  assert.deepEqual(events[0].delivery, { discord: 'sent' });
  assert.equal(pushed.length, 0);
});

test('the store loads its remote copy on start and saves every change to it, in order', async () => {
  const saved: string[] = [];
  const remote = {
    load: async () => JSON.stringify({ devices: {}, alerts: [], events: [] }),
    save: async (json: string) => {
      await new Promise((resolve) => setTimeout(resolve, saved.length === 0 ? 30 : 0));
      saved.push(json);
    },
  };
  const first = new Store(null);
  await first.useRemote(remote);
  const deviceId = seedDevice(first, { email: 'a@example.com' });
  await first.flush();
  addAlert(first, deviceId);
  await first.flush();
  assert.equal(saved.length, 2);
  assert.equal(JSON.parse(saved[1]).alerts.length, 1, 'the newer snapshot is saved last');

  // A fresh server (empty disk) gets everything back from the remote copy.
  let resubscribed = 0;
  const second = new Store(null);
  second.onAlertsChanged(() => void resubscribed++);
  await second.useRemote({ load: async () => saved[1], save: async () => {} });
  assert.equal(second.listAlerts().length, 1);
  assert.equal(second.getDevice(deviceId)?.email, 'a@example.com');
  assert.equal(resubscribed, 1, 'the watcher is told about the loaded alerts');
});
