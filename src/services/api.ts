import * as SecureStore from 'expo-secure-store';
import type {
  AlertEvent,
  AlertInput,
  AlertPatch,
  AlertRule,
  DestinationStatus,
} from '../types/alerts';

const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/$/, '');
const CREDENTIALS_KEY = 'gainzalgo.alertServer.device';

export const apiConfigured = API_BASE.length > 0;

interface Credentials {
  deviceId: string;
  token: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

let credentials: Credentials | null = null;
let registering: Promise<Credentials> | null = null;

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

async function register(): Promise<Credentials> {
  const response = await fetch(`${API_BASE}/api/devices`, { method: 'POST' });
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  const body = (await response.json()) as Credentials;
  await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(body));
  return body;
}

async function ensureCredentials(): Promise<Credentials> {
  if (credentials) return credentials;
  const stored = await SecureStore.getItemAsync(CREDENTIALS_KEY);
  if (stored) {
    try {
      credentials = JSON.parse(stored) as Credentials;
      return credentials;
    } catch {
      // Fall through and register again.
    }
  }
  registering ??= register().finally(() => {
    registering = null;
  });
  credentials = await registering;
  return credentials;
}

async function request<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  if (!apiConfigured) throw new ApiError('No alert server is configured for this build.', 0);
  const auth = await ensureCredentials();
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.deviceId}:${auth.token}`,
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError('The alert server is unreachable.', 0);
  }
  if (response.status === 401 && !retried) {
    // The server lost this device (for example a fresh deploy). Register again once.
    credentials = null;
    await SecureStore.deleteItemAsync(CREDENTIALS_KEY);
    return request<T>(path, init, true);
  }
  if (!response.ok) throw new ApiError(await readError(response), response.status);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const json = (body: unknown) => JSON.stringify(body);

export const alertServer = {
  async health(): Promise<boolean> {
    if (!apiConfigured) return false;
    try {
      const response = await fetch(`${API_BASE}/api/health`);
      return response.ok;
    } catch {
      return false;
    }
  },
  destinations: () => request<DestinationStatus>('/destinations'),
  sendEmailConfirmation: (email: string) => request<{ ok: true }>('/destinations/email', { method: 'POST', body: json({ email }) }),
  removeEmail: () => request<DestinationStatus>('/destinations/email', { method: 'DELETE' }),
  saveDiscord: (url: string) => request<DestinationStatus>('/destinations/discord', { method: 'PUT', body: json({ url }) }),
  removeDiscord: () => request<DestinationStatus>('/destinations/discord', { method: 'DELETE' }),
  saveWebhook: (url: string) => request<DestinationStatus>('/destinations/webhook', { method: 'PUT', body: json({ url }) }),
  removeWebhook: () => request<DestinationStatus>('/destinations/webhook', { method: 'DELETE' }),
  setPushToken: (token: string | null) => request<DestinationStatus>('/destinations/push', { method: 'PUT', body: json({ token }) }),
  listAlerts: () => request<{ alerts: AlertRule[] }>('/alerts').then((body) => body.alerts),
  createAlert: (input: AlertInput) =>
    request<{ alert: AlertRule }>('/alerts', { method: 'POST', body: json(input) }).then((body) => body.alert),
  updateAlert: (id: string, patch: AlertPatch) =>
    request<{ alert: AlertRule }>(`/alerts/${encodeURIComponent(id)}`, { method: 'PATCH', body: json(patch) }).then(
      (body) => body.alert,
    ),
  deleteAlert: (id: string) => request<void>(`/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  listEvents: () => request<{ events: AlertEvent[] }>('/events?limit=50').then((body) => body.events),
};
