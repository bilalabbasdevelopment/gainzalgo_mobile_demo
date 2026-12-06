import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AlertEvent, AlertRule } from '../../shared/alerts';

export interface DeviceRecord {
  id: string;
  tokenHash: string;
  createdAt: number;
  email: string | null;
  emailConfirmed: boolean;
  discordWebhookUrl: string | null;
  webhookUrl: string | null;
  pushToken: string | null;
}

export type StoredAlert = AlertRule & { deviceId: string };
export type StoredEvent = AlertEvent & { deviceId: string };

interface Snapshot {
  devices: Record<string, DeviceRecord>;
  alerts: StoredAlert[];
  events: StoredEvent[];
}

const MAX_EVENTS_PER_DEVICE = 100;

/** A copy of the store kept off the machine, for hosts whose disk is wiped on every restart (Render free). */
export interface RemoteCopy {
  load(): Promise<string | null>;
  save(json: string): Promise<void>;
}

function parseSnapshot(json: string): Snapshot {
  const parsed = JSON.parse(json) as Partial<Snapshot>;
  return {
    devices: parsed.devices ?? {},
    alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
    events: Array.isArray(parsed.events) ? parsed.events : [],
  };
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Small JSON-file store. Good enough for a demo server with one process;
 * pass `null` as the file for an in-memory store (tests).
 */
export class Store {
  private data: Snapshot = { devices: {}, alerts: [], events: [] };
  private writeTimer: NodeJS.Timeout | undefined;
  private listeners = new Set<() => void>();
  private remote: RemoteCopy | null = null;
  // Remote saves run one after another so an older snapshot never lands after a newer one.
  private remoteQueue: Promise<void> = Promise.resolve();

  constructor(private readonly file: string | null) {
    if (file && fs.existsSync(file)) {
      try {
        this.data = parseSnapshot(fs.readFileSync(file, 'utf8'));
      } catch (error) {
        console.error(`Could not read ${file}; starting empty.`, error);
      }
    }
  }

  /**
   * Loads the remote copy (when it has one) over whatever the file held, then keeps it updated on every change.
   * Call before the server starts taking requests.
   */
  async useRemote(remote: RemoteCopy): Promise<void> {
    const json = await remote.load();
    if (json) {
      this.data = parseSnapshot(json);
      for (const listener of this.listeners) listener();
    }
    this.remote = remote;
  }

  /** Called whenever the set of alerts changes, so the watcher can resubscribe. */
  onAlertsChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(alertsChanged = false) {
    if (alertsChanged) for (const listener of this.listeners) listener();
    if (!this.file && !this.remote) return;
    if (this.writeTimer) return;
    this.writeTimer = setTimeout(() => this.flush(), 250);
  }

  /** Writes pending changes; the promise settles once the remote copy (if any) has them too. */
  flush(): Promise<void> {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = undefined;
    const json = JSON.stringify(this.data);
    if (this.file) {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const temp = `${this.file}.tmp`;
      fs.writeFileSync(temp, json, { mode: 0o600 });
      fs.renameSync(temp, this.file);
    }
    const remote = this.remote;
    if (remote) {
      this.remoteQueue = this.remoteQueue
        .then(() => remote.save(json))
        .catch((error) => console.error('Saving the remote copy failed:', error instanceof Error ? error.message : error));
    }
    return this.remoteQueue;
  }

  createDevice(): { device: DeviceRecord; token: string } {
    const token = crypto.randomBytes(32).toString('hex');
    const device: DeviceRecord = {
      id: crypto.randomUUID(),
      tokenHash: hashToken(token),
      createdAt: Date.now(),
      email: null,
      emailConfirmed: false,
      discordWebhookUrl: null,
      webhookUrl: null,
      pushToken: null,
    };
    this.data.devices[device.id] = device;
    this.changed();
    return { device, token };
  }

  authenticate(deviceId: string, token: string): DeviceRecord | null {
    const device = this.data.devices[deviceId];
    if (!device) return null;
    const expected = Buffer.from(device.tokenHash, 'hex');
    const actual = Buffer.from(hashToken(token), 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual) ? device : null;
  }

  getDevice(deviceId: string): DeviceRecord | null {
    return this.data.devices[deviceId] ?? null;
  }

  updateDevice(deviceId: string, patch: Partial<Omit<DeviceRecord, 'id' | 'tokenHash' | 'createdAt'>>): DeviceRecord | null {
    const device = this.data.devices[deviceId];
    if (!device) return null;
    Object.assign(device, patch);
    this.changed();
    return device;
  }

  listAlerts(deviceId?: string): StoredAlert[] {
    return deviceId ? this.data.alerts.filter((alert) => alert.deviceId === deviceId) : this.data.alerts.slice();
  }

  getAlert(deviceId: string, id: string): StoredAlert | null {
    return this.data.alerts.find((alert) => alert.deviceId === deviceId && alert.id === id) ?? null;
  }

  addAlert(alert: StoredAlert) {
    this.data.alerts.push(alert);
    this.changed(true);
  }

  updateAlert(deviceId: string, id: string, patch: Partial<AlertRule>): StoredAlert | null {
    const alert = this.getAlert(deviceId, id);
    if (!alert) return null;
    Object.assign(alert, patch);
    this.changed(patch.enabled !== undefined || patch.timeframe !== undefined);
    return alert;
  }

  /** Bookkeeping after a fire; does not change subscriptions. */
  markFired(id: string, firedAt: number, signalTime: number) {
    const alert = this.data.alerts.find((item) => item.id === id);
    if (!alert) return;
    alert.lastTriggeredAt = firedAt;
    alert.lastSignalTime = signalTime;
    this.changed();
  }

  deleteAlert(deviceId: string, id: string): boolean {
    const before = this.data.alerts.length;
    this.data.alerts = this.data.alerts.filter((alert) => !(alert.deviceId === deviceId && alert.id === id));
    const removed = this.data.alerts.length !== before;
    if (removed) this.changed(true);
    return removed;
  }

  addEvent(event: StoredEvent) {
    this.data.events.push(event);
    const mine = this.data.events.filter((item) => item.deviceId === event.deviceId);
    if (mine.length > MAX_EVENTS_PER_DEVICE) {
      const drop = new Set(mine.slice(0, mine.length - MAX_EVENTS_PER_DEVICE).map((item) => item.id));
      this.data.events = this.data.events.filter((item) => !drop.has(item.id));
    }
    this.changed();
  }

  listEvents(deviceId: string, limit = 50): StoredEvent[] {
    return this.data.events
      .filter((event) => event.deviceId === deviceId)
      .slice(-limit)
      .reverse();
  }
}
