const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISCORD_WEBHOOK =
  /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_\-]+$/;

export function isValidEmail(value: string): boolean {
  return EMAIL.test(value.trim());
}

export function isValidDiscordWebhook(value: string): boolean {
  return DISCORD_WEBHOOK.test(value.trim());
}

export function parsePrice(value: string): number | null {
  const normalized = value.replace(/,/g, '').trim();
  if (!normalized) return null;
  const price = Number(normalized);
  if (!Number.isFinite(price) || price <= 0) return null;
  return price;
}
