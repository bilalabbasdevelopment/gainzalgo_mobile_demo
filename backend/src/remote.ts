import type { RemoteCopy } from './store';

/**
 * Keeps the store in Upstash Redis (free tier) through its REST API, for hosts whose disk does not survive a
 * restart. The whole store is one JSON value; a demo server's data is far below Upstash's 1 MB request limit.
 */
export function upstashCopy(url: string, token: string, key = 'gainzalgo:store'): RemoteCopy {
  const base = url.replace(/\/$/, '');
  const headers = { Authorization: `Bearer ${token}` };
  return {
    async load() {
      const response = await fetch(`${base}/get/${encodeURIComponent(key)}`, { headers, signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`Upstash read failed (${response.status})`);
      const body = (await response.json()) as { result: string | null };
      return body.result;
    },
    async save(json) {
      const response = await fetch(`${base}/set/${encodeURIComponent(key)}`, {
        method: 'POST',
        headers,
        body: json,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Upstash write failed (${response.status})`);
    },
  };
}
