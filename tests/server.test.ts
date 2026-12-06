import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { app } from '../backend/src/index';

async function withServer(run: (base: string) => Promise<void>): Promise<void> {
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test('email confirmation fails closed when SMTP is not configured', async () => {
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_FROM;
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/email/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: 'device-12345678', email: 'trader@example.com' }),
    });
    assert.equal(response.status, 503);
    const body = (await response.json()) as { ok: boolean };
    assert.equal(body.ok, false);
  });
});

test('invalid webhook is rejected and a skipped delivery is not reported as success', async () => {
  await withServer(async (base) => {
    const bad = await fetch(`${base}/api/alerts/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: 'device-12345678',
        title: 'BTC/USDT alert',
        body: 'Price crossed above 1',
        discordWebhookUrl: 'https://example.com/hook',
      }),
    });
    assert.equal(bad.status, 502);
    const badBody = (await bad.json()) as { ok: boolean; discord: string };
    assert.equal(badBody.ok, false);
    assert.equal(badBody.discord, 'failed');

    const skipped = await fetch(`${base}/api/alerts/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: 'device-12345678',
        title: 'BTC/USDT alert',
        body: 'Price crossed above 1',
      }),
    });
    const skippedBody = (await skipped.json()) as { ok: boolean; discord: string; email: string };
    assert.equal(skippedBody.ok, false);
    assert.equal(skippedBody.discord, 'skipped');
    assert.equal(skippedBody.email, 'skipped');
  });
});

test('discord webhook delivery posts when a webhook URL is configured', async (t) => {
  const webhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhook) {
    t.skip('DISCORD_WEBHOOK_URL is not set, so no live webhook was called');
    return;
  }
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/alerts/dispatch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: 'device-12345678',
        title: 'GainzAlgo test',
        body: 'Webhook delivery check',
        discordWebhookUrl: webhook,
      }),
    });
    const body = (await response.json()) as { ok: boolean; discord: string };
    assert.equal(response.ok, true);
    assert.equal(body.discord, 'sent');
    assert.equal(body.ok, true);
  });
});
