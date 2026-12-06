# GainzAlgo mobile demo

A React Native (Expo) demo for **Android and iOS** with three features only:

1. **Chart** — live BTC/USDT candlesticks  
2. **Replay** — hide future candles and play history forward  
3. **Alerts** — price rules with local notifications, email, and Discord  

There is no login, no full GainzAlgo website clone, and no proprietary BUY/SELL signals.

The GainzAlgo website alerts on **V2 Alpha BUY/SELL signals**. This demo uses **price conditions** (crosses above, crosses below, reaches) because no public signal API is available. Do not invent fake BUY/SELL/TP/SL labels. The stub for a future provider is `src/indicators/gainzAlgo.ts`.

## What is included

- Historical candles from Binance REST (`/api/v3/klines`)
- Live candles from Binance WebSocket (`btcusdt@kline_<interval>`)
- Timeframes: 1m, 5m, 15m, 1h, 4h, 1d
- Volume bars, scroll, and pinch zoom (Lightweight Charts 4.2.3 in a WebView)
- Replay: pick a candle, hide the future, play / pause / step / speed / exit
- Price alerts on real mini-ticker prices
- Local notifications while the app is open (Expo Go)
- Email confirmation + alert mail, and Discord webhooks, via a small Express server

Binance public market data does not need an API key.

## Why there is a Node backend

React Native handles the chart, price watching, alert logic, and **local** notifications.

Email and Discord need a backend because:

- SMTP passwords must not ship inside an APK/IPA
- Confirmation links need an HTTP endpoint the browser can open
- Discord delivery is posted by the server after the app calls `POST /api/alerts/dispatch`

Local notifications still work if the server is down. Email and Discord do not.

## Setup

Requirements: Node.js 22, npm, and Expo Go (or a simulator).

```bash
npm install
npm install --prefix backend
cp .env.example .env
cp backend/.env.example backend/.env
```

### Find your computer LAN IP (physical phone)

Phone and PC must be on the same Wi‑Fi. On Linux/macOS:

```bash
hostname -I
# or
ip -4 addr show | grep inet
```

Use the Wi‑Fi address (for example `192.168.1.20`). Ignore `127.0.0.1` and Docker bridges like `172.17.0.1`.

### Configure env files

Mobile `.env`:

```env
# Physical phone (example — use YOUR LAN IP)
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:8787

# Android emulator instead:
# EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8787

# iOS simulator instead:
# EXPO_PUBLIC_API_BASE_URL=http://localhost:8787
```

Server `backend/.env`:

```env
PORT=8787
# Must be reachable from the phone browser (same LAN URL as above)
PUBLIC_BASE_URL=http://192.168.1.20:8787

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=you@gmail.com
SMTP_PASS=your_16_char_app_password
SMTP_FROM=you@gmail.com
```

**Gmail:** turn on 2-Step Verification, create an **App password** (usually 16 characters), and use that as `SMTP_PASS`. Do not use your normal Gmail password.

Do **not** put a Discord webhook in `backend/.env`. Paste it in the app Destinations tab.

`.env` and `backend/.env` are gitignored. Commit only the `.env.example` files.

### Start the apps

Terminal A — alert server:

```bash
npm run server
```

Check:

```bash
curl http://192.168.1.20:8787/api/health
# expect: {"ok":true,"emailConfigured":true}
```

Terminal B — Expo:

```bash
npx expo start
```

Scan the QR code with Expo Go. After changing `.env`, restart Expo and reload the app so `EXPO_PUBLIC_API_BASE_URL` is picked up.

- Linux + Expo Go on Android works for day-to-day demos  
- iOS Simulator needs Xcode on a Mac  

## Environment variables

Mobile (`.env`):

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | Alert server base URL. Bundled into the app; not a secret. |

Server (`backend/.env`):

| Name | Purpose |
|---|---|
| `PORT` | Server port. Default `8787`. |
| `PUBLIC_BASE_URL` | Origin used inside email confirmation links. On a phone this must be the LAN URL, not `localhost`. |
| `SMTP_HOST` | SMTP host. Email is disabled when empty. |
| `SMTP_PORT` | Usually `587`. |
| `SMTP_SECURE` | `true` for port 465. |
| `SMTP_USER` / `SMTP_PASS` | Mailbox credentials. Never commit these. |
| `SMTP_FROM` | From address. Required with `SMTP_HOST` before mail is sent. |

Anything prefixed with `EXPO_PUBLIC_` is public in the client bundle. Keep SMTP secrets on the server only.

## Alerts UI (three tabs)

| Tab | Purpose |
|---|---|
| **This chart** | Watchlist of instruments (search, add/remove, Save, max 20). Starts with BTC/USDT. |
| **All alerts** | Create / edit / enable / disable / delete **price** rules. |
| **Destinations** | Confirm email and optionally add a Discord webhook. |

Price conditions:

- **Crosses above** — previous price below the level, current price at or above it  
- **Crosses below** — previous price above the level, current price below it  
- **Reaches** — price crosses the level in either direction  

A crossing fires once. It can fire again only after price moves back across the level. Duplicate rules (same symbol + condition + price) are rejected.

### Monitoring limits

- Prices come from Binance **miniTicker** while the app runs  
- Evaluation runs in the **foreground**  
- Expo Go supports **local** notifications; remote push is limited on recent Expo Go Android builds  
- There is no server-side price watcher in this demo — background alerts are not reliable  

## How to test (step by step)

### 1) Server reachable from the phone

1. Start `npm run server`  
2. Open the app → **Alerts** → **Destinations**  
3. Status must say **Alert server reachable**  

If it says unreachable: wrong `EXPO_PUBLIC_API_BASE_URL`, server not running, or phone not on the same Wi‑Fi. Reload the app after fixing `.env`.

### 2) Configure email

1. Fill SMTP in `backend/.env` and restart the server  
2. Destinations → enter your email → **Send confirmation link**  
3. Open Inbox **and Spam**  
4. Open the confirmation link (phone must reach `PUBLIC_BASE_URL`)  
5. Back in the app → **Refresh confirmation status** → should show confirmed  

If send fails: check App password length, SMTP fields, and the server terminal for errors.

### 3) Configure Discord (optional)

1. Create a Discord account and a server (or use an existing one)  
2. Server settings → **Integrations** → **Webhooks** → **New Webhook**  
3. Copy the URL (`https://discord.com/api/webhooks/...`)  
4. App → Destinations → paste URL → **Add**  
5. A test message should appear in that Discord channel  

Treat the webhook URL like a password. Do not commit it.

### 4) Create a price alert that will fire soon

1. **This chart** — keep BTC/USDT (or add another USDT pair) → **Save**  
2. Note the live price on the chart header  
3. **All alerts** — select the **same** symbol  
4. Pick a level **close** to live price, for example:  
   - Live `44380` → **Crosses below 44360**, or  
   - Live `44380` → **Crosses above 44410**  
5. Tap **Create alert** and allow notifications if asked  

Avoid levels far from the market (slow to hit) or on the wrong side of price (for example “crosses above” a level the market is already above — that waits until price goes below first, then back up).

### 5) Keep the app open and wait

When price crosses the level:

| Channel | What you should see |
|---|---|
| App | Alert status **Triggered** (with time) |
| Phone | Local Expo notification |
| Email | Alert mail (if email confirmed; check Spam) |
| Discord | Channel message (if webhook saved) |

If nothing happens: app was backgrounded, level was not actually crossed, or the alert symbol does not match the pair you are watching.

### 6) Minimal test without email/Discord

You can skip Destinations and still verify:

1. Create a near-price alert  
2. Keep the app open  
3. Confirm local notification + **Triggered** status  

## How to test Replay

1. Tap **Replay**  
2. Tap a historical candle (use **Cancel** on mobile if you change your mind)  
3. Candles after that point disappear; live socket disconnects  
4. Use play, pause, step, speed, and the bar counter  
5. Exit restores the full series and live updates  

## Scripts

```bash
npm test          # replay, alert, Binance, and server tests
npm run typecheck
npm run server
npx expo start
```

## EAS builds

```bash
npx eas-cli login
npx eas-cli build -p android --profile preview
npx eas-cli build -p ios --profile preview
```

iOS needs an Apple Developer account. Set `EXPO_PUBLIC_API_BASE_URL` in EAS env to a deployed alert server URL if needed. Never put SMTP passwords or Discord webhooks in EAS public env.

## Automated tests

- Logic: replay playhead, crossing rules, duplicate suppression, destination validation  
- Market: Binance klines per timeframe and kline socket reconnect  
- Server: SMTP-required confirmation errors, invalid Discord URL rejection, skipped delivery when no destination is set. A live Discord post runs only if `DISCORD_WEBHOOK_URL` is set for that test run  

Manual UI checks are done with Expo Go on a device.

## Security checklist before GitHub

- [ ] `.env` and `backend/.env` are not committed  
- [ ] Only `.env.example` files are in the repo  
- [ ] No SMTP password or Discord webhook in README or source  
- [ ] `git status` does not list secret env files  

## Demo vs GainzAlgo website

| Topic | GainzAlgo Charts | This demo |
|---|---|---|
| Alert trigger | V2 Alpha BUY/SELL signals | Price crosses above / below / reaches |
| Chart pair | Many markets | BTC/USDT chart (watchlist can add more USDT pairs) |
| Destinations | Email, Discord, webhook | Email + Discord via Express |
| Signals on chart | BUY/SELL + TP/SL | Not included (no API) |
