import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app';
import { fireSignal, watchKeys } from './engine';
import { upstashCopy } from './remote';
import { Store } from './store';
import { SignalWatcher } from './watcher';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const DATA_FILE = process.env.DATA_FILE || path.join(here, '..', 'data', 'store.json');
const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = process.env;

async function main() {
  const store = new Store(DATA_FILE);
  if (UPSTASH_REDIS_REST_URL && UPSTASH_REDIS_REST_TOKEN) {
    // Free hosts wipe the disk on restart, so the data lives in Upstash Redis instead.
    await store.useRemote(upstashCopy(UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN));
    console.log('Store: Upstash Redis');
  } else {
    console.log(`Store: ${DATA_FILE}`);
  }

  const watcher = new SignalWatcher(async (key, signal) => {
    const events = await fireSignal(store, key, signal);
    if (events.length > 0) {
      console.log(`${key.symbol} ${key.timeframe} ${signal.side.toUpperCase()} → ${events.length} alert(s)`);
    }
  });
  const syncWatcher = () => watcher.setKeys(watchKeys(store));
  store.onAlertsChanged(syncWatcher);
  syncWatcher();

  const app = createApp({ store, publicBaseUrl: PUBLIC_BASE_URL });
  const server = app.listen(PORT, () => {
    console.log(`Alert server listening on ${PORT} (public URL ${PUBLIC_BASE_URL})`);
  });

  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    watcher.stop();
    // Give the last save (file and Upstash) a moment to finish before exiting.
    const done = () => server.close(() => process.exit(0));
    void Promise.race([store.flush(), new Promise((resolve) => setTimeout(resolve, 5000))]).then(done, done);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('The alert server could not start:', error);
  process.exit(1);
});
