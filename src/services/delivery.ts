const API_BASE = (process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8787').replace(/\/$/, '');

export interface DeliveryResult {
  ok: boolean;
  email: 'sent' | 'skipped' | 'failed';
  discord: 'sent' | 'skipped' | 'failed';
  error?: string;
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error || `Request failed (${response.status})`;
  } catch {
    return `Request failed (${response.status})`;
  }
}

export async function checkServer(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/api/health`);
    return response.ok;
  } catch {
    return false;
  }
}

export async function requestEmailConfirmation(deviceId: string, email: string): Promise<void> {
  const response = await fetch(`${API_BASE}/api/email/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId, email }),
  });
  if (!response.ok) throw new Error(await readError(response));
}

export async function fetchEmailStatus(deviceId: string): Promise<{ confirmed: boolean; email: string | null }> {
  const response = await fetch(`${API_BASE}/api/email/status?deviceId=${encodeURIComponent(deviceId)}`);
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as { confirmed: boolean; email: string | null };
}

export async function dispatchAlert(input: {
  deviceId: string;
  title: string;
  body: string;
  discordWebhookUrl?: string;
}): Promise<DeliveryResult> {
  try {
    const response = await fetch(`${API_BASE}/api/alerts/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const body = (await response.json()) as DeliveryResult & { error?: string; discordError?: string; emailError?: string };
    const error = body.error || body.discordError || body.emailError;
    return {
      ok: Boolean(body.ok),
      email: body.email ?? 'skipped',
      discord: body.discord ?? 'skipped',
      error,
    };
  } catch {
    return {
      ok: false,
      email: 'failed',
      discord: input.discordWebhookUrl ? 'failed' : 'skipped',
      error: 'Alert server is unreachable.',
    };
  }
}

export function describeDelivery(result: DeliveryResult): string {
  const parts: string[] = [];
  if (result.discord === 'sent') parts.push('Discord delivered');
  if (result.email === 'sent') parts.push('Email delivered');
  if (result.discord === 'failed') parts.push(result.error || 'Discord delivery failed');
  if (result.email === 'failed') parts.push(result.error || 'Email delivery failed');
  if (parts.length === 0) return 'No destination accepted the alert. Confirm email or add a Discord webhook.';
  return parts.join('. ');
}
