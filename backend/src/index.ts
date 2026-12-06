import 'dotenv/config';
import cors from 'cors';
import crypto from 'crypto';
import express from 'express';
import nodemailer from 'nodemailer';

const PORT = Number(process.env.PORT || 8787);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DISCORD_WEBHOOK =
  /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_\-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface DeviceRecord {
  email?: string;
  confirmed: boolean;
}

interface TokenRecord {
  deviceId: string;
  email: string;
  exp: number;
}

const devices = new Map<string, DeviceRecord>();
const tokens = new Map<string, TokenRecord>();
const hits = new Map<string, number[]>();

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function mailer() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });
}

function allow(key: string, limit: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((stamp) => now - stamp < 60_000);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, emailConfigured: smtpConfigured() });
});

app.post('/api/email/confirm', async (req, res) => {
  const deviceId = String(req.body?.deviceId ?? '');
  const email = String(req.body?.email ?? '').trim();
  if (deviceId.length < 8 || !EMAIL.test(email)) {
    res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
    return;
  }
  if (!allow(`email:${deviceId}`, 5)) {
    res.status(429).json({ ok: false, error: 'Too many confirmation attempts. Wait a minute.' });
    return;
  }
  if (!smtpConfigured()) {
    res.status(503).json({
      ok: false,
      error: 'Email delivery is not configured on the server. Set SMTP_HOST and SMTP_FROM.',
    });
    return;
  }

  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, { deviceId, email, exp: Date.now() + 60 * 60 * 1000 });
  const link = `${PUBLIC_BASE_URL}/api/email/confirm/${token}`;

  try {
    await mailer().sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: 'Confirm your GainzAlgo alert email',
      text: `Open this link to confirm ${email} for price alerts:\n\n${link}\n\nThe link expires in one hour.`,
    });
    res.json({ ok: true });
  } catch {
    tokens.delete(token);
    res.status(502).json({ ok: false, error: 'The confirmation email could not be sent.' });
  }
});

app.get('/api/email/confirm/:token', (req, res) => {
  const row = tokens.get(req.params.token);
  if (!row || row.exp < Date.now()) {
    res.status(400).type('html').send('<p>This confirmation link is invalid or expired.</p>');
    return;
  }
  devices.set(row.deviceId, { email: row.email, confirmed: true });
  tokens.delete(req.params.token);
  res.type('html').send('<p>Email confirmed. Return to the app and refresh confirmation status.</p>');
});

app.get('/api/email/status', (req, res) => {
  const deviceId = String(req.query.deviceId ?? '');
  const row = devices.get(deviceId);
  res.json({ confirmed: Boolean(row?.confirmed), email: row?.email ?? null });
});

app.post('/api/alerts/dispatch', async (req, res) => {
  const deviceId = String(req.body?.deviceId ?? '');
  const title = String(req.body?.title ?? '').slice(0, 120);
  const body = String(req.body?.body ?? '').slice(0, 500);
  const discordWebhookUrl = String(req.body?.discordWebhookUrl ?? '').trim();
  if (!title || !body || deviceId.length < 8) {
    res.status(400).json({ ok: false, error: 'Alert payload is incomplete.' });
    return;
  }
  if (!allow(`dispatch:${deviceId}`, 30)) {
    res.status(429).json({ ok: false, error: 'Too many alert deliveries. Wait a minute.' });
    return;
  }

  const result: {
    ok: boolean;
    email: 'sent' | 'skipped' | 'failed';
    discord: 'sent' | 'skipped' | 'failed';
    error?: string;
    discordError?: string;
    emailError?: string;
  } = { ok: false, email: 'skipped', discord: 'skipped' };

  if (discordWebhookUrl) {
    if (!DISCORD_WEBHOOK.test(discordWebhookUrl)) {
      result.discord = 'failed';
      result.discordError = 'Webhook URL must be a Discord webhook.';
    } else {
      try {
        const response = await fetch(discordWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: `**${title}**\n${body}` }),
        });
        result.discord = response.ok ? 'sent' : 'failed';
        if (!response.ok) result.discordError = `Discord responded ${response.status}.`;
      } catch {
        result.discord = 'failed';
        result.discordError = 'Discord webhook request failed.';
      }
    }
  }

  const device = devices.get(deviceId);
  if (device?.confirmed && device.email) {
    if (!smtpConfigured()) {
      result.email = 'failed';
      result.emailError = 'Email delivery is not configured on the server.';
    } else {
      try {
        await mailer().sendMail({
          from: process.env.SMTP_FROM,
          to: device.email,
          subject: title,
          text: body,
        });
        result.email = 'sent';
      } catch {
        result.email = 'failed';
        result.emailError = 'The alert email could not be sent.';
      }
    }
  }

  result.ok = result.email === 'sent' || result.discord === 'sent';
  const status = result.ok ? 200 : result.discord === 'failed' || result.email === 'failed' ? 502 : 200;
  res.status(status).json(result);
});

export { app };

const entry = process.argv[1] ?? '';
const launchedDirectly = entry.endsWith('index.ts') || entry.endsWith('index.js');
if (launchedDirectly) {
  app.listen(PORT, () => {
    console.log(`Alert server listening on ${PORT}`);
  });
}
