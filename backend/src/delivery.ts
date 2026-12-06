import dns from 'node:dns/promises';
import net from 'node:net';
import nodemailer from 'nodemailer';
import type { DeliveryOutcome } from '../../shared/alerts';

const DISCORD_WEBHOOK = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/;
const EXPO_PUSH_TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/;
const TIMEOUT_MS = 8000;

/** Email goes out over SMTP (for example Gmail with an App password); it is off until SMTP_HOST and SMTP_FROM are set. */
export function emailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

export function isDiscordWebhook(url: string): boolean {
  return DISCORD_WEBHOOK.test(url);
}

export function isExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN.test(token);
}

function isPrivateAddress(address: string): boolean {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const lower = address.toLowerCase();
  if (lower.startsWith('::ffff:')) return isPrivateAddress(lower.slice(7));
  return lower === '::' || lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
}

/**
 * A user-supplied webhook must be public HTTPS. Resolving the host and refusing
 * private ranges keeps the server from being used to reach its own network.
 */
export async function checkWebhookUrl(raw: string): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'Enter a full webhook URL starting with https://';
  }
  if (url.protocol !== 'https:') return 'Webhook URLs must use https://';
  if (url.username || url.password) return 'Webhook URLs cannot contain a username or password.';
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return 'Webhook URLs must point to a public host.';
  }
  try {
    const records = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((record) => isPrivateAddress(record.address))) {
      return 'Webhook URLs must point to a public host.';
    }
  } catch {
    return 'That webhook host could not be found.';
  }
  return null;
}

export function maskUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const tail = parsed.pathname.slice(-4);
    return `${parsed.host}/…${tail}`;
  } catch {
    return '…';
  }
}

export async function sendEmail(to: string, subject: string, text: string): Promise<DeliveryOutcome> {
  return (await sendEmailDetailed(to, subject, text)).outcome;
}

/** Shown in the app when the mail server refuses the login. */
export const EMAIL_LOGIN_FAILED =
  'The alert server could not sign in to its mail account. Check SMTP_USER and SMTP_PASS (Gmail needs an App password).';

/** Like sendEmail, plus a reason the person can act on when the mail server refuses. */
export async function sendEmailDetailed(
  to: string,
  subject: string,
  text: string,
): Promise<{ outcome: DeliveryOutcome; reason?: string }> {
  if (!emailConfigured()) return { outcome: 'failed' };
  try {
    await nodemailer
      .createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth:
          process.env.SMTP_USER && process.env.SMTP_PASS
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
            : undefined,
        connectionTimeout: TIMEOUT_MS,
        greetingTimeout: TIMEOUT_MS,
        socketTimeout: TIMEOUT_MS,
      })
      .sendMail({ from: process.env.SMTP_FROM, to, subject, text });
    return { outcome: 'sent' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Email delivery failed:', message);
    const code = (error as { code?: string; responseCode?: number }) ?? {};
    const loginFailed = code.code === 'EAUTH' || code.responseCode === 535;
    return { outcome: 'failed', reason: loginFailed ? EMAIL_LOGIN_FAILED : undefined };
  }
}

async function postJson(url: string, payload: unknown): Promise<DeliveryOutcome> {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

export function sendDiscord(url: string, title: string, body: string): Promise<DeliveryOutcome> {
  // allowed_mentions stops alert text from pinging @everyone or roles.
  return postJson(url, { content: `**${title}**\n${body}`, allowed_mentions: { parse: [] } });
}

export function sendWebhook(url: string, payload: Record<string, unknown>): Promise<DeliveryOutcome> {
  return postJson(url, payload);
}

export async function sendPush(token: string, title: string, body: string, data: Record<string, unknown>): Promise<DeliveryOutcome> {
  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to: token, title, body, data, sound: 'default', channelId: 'alerts', priority: 'high' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return 'failed';
    const result = (await response.json()) as { data?: { status?: string } };
    return result.data?.status === 'ok' ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
