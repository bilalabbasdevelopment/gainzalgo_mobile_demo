# GainzAlgo mobile demo

A React Native (Expo) app for **Android and iOS** with three features, built to follow the phone layout of
[gainzalgo.com/charts](https://gainzalgo.com/charts):

1. **Chart.** BTC/USDT candlesticks with live updates, timeframes 1m to 1d, volume, pinch zoom and scroll.
2. **Replay.** Pick a bar, hide the candles after it, then play, pause, change speed or advance one candle at a
   time. Includes paper trading: Buy or Sell, size, optional TP/SL, Close, and a result card with entry, exit and PnL.
3. **Alerts.** The site's flow: choose a **Timeframe**, **Signals** (Buy and Sell, Buy, or Sell) and **Send to**
   (Phone, Email, Discord, Webhook), then **Create alert**. Tabs are **This chart**, **All alerts** (Add instrument,
   edit rows, Save) and **Destinations**. Alerts are evaluated on a server, so they keep firing when the app is closed.

There is no login. The app has one screen.

## Builds

- **Android (.apk):** [download](https://expo.dev/artifacts/eas/tGMPVo8IvpwhF_8AjQUM2RP6xjA2FPJNYKxqHx8lZVM.apk).
  It installs on any Android phone (allow installs from this source when asked) and talks to the demo alert server
  at https://gainzalgo.alwaysdata.net.
- **iOS (.ipa):** see [Build the APK and IPA](#build-the-apk-and-ipa). An `.ipa` that installs on an iPhone has to be
  signed by an Apple Developer team.

## Data provider

**Binance public market data.** It needs no API key and has no trial limits.

| Use | Endpoint |
|---|---|
| History (1000 bars per timeframe, so Replay has depth) | `GET https://data-api.binance.vision/api/v3/klines` |
| Live candles and 24h change (WebSocket) | `wss://data-stream.binance.vision/stream?streams=btcusdt@kline_<tf>/btcusdt@miniTicker` |
| Instrument search for alerts | `GET https://data-api.binance.vision/api/v3/exchangeInfo` |

The app uses the `binance.vision` market-data hosts on purpose. `api.binance.com` and `stream.binance.com` refuse
US IP addresses (HTTP 451); these hosts serve the same public data without that block. After a dropped connection,
the app reloads candle history and merges it in, so no gaps are left on the chart.

## Notes on the approach

**Signals.** On gainzalgo.com, alerts watch for BUY/SELL signals from the V2 Alpha indicator. That indicator is
proprietary and has no public API, so this demo uses a transparent stand-in: an **EMA 9 / EMA 21 crossover on
closed candles** ([shared/signals.ts](shared/signals.ts)). The same function draws the BUY/SELL markers on the chart
and decides when the server fires an alert, so the markers you see are exactly what alerts react to. The UI labels
them "EMA 9/21 Signals" (chart pill) and "Demo signals · EMA 9/21 cross" (alert popup). Swapping in a real signal
source means replacing that one module.

**Replay update interval.** The replay bar's **Tick** menu has the site's options: 150ms, 350ms, 650ms, **1 tick**
and the timeframes below the chart's. As on gainzalgo.com, **1 tick** (the default) advances one whole bar per
update; it is not a trade-by-trade replay, which free market data can't provide. Choosing a lower timeframe (for
example 1m on a 1h chart) loads those candles from Binance and builds the bar from them step by step, so TP/SL in
paper trading is checked inside the bar. **Step forward** always moves one whole bar.

**Where alerts run.** The app saves alerts to a small Node server ([backend/](backend/)). The server keeps one
Binance WebSocket open for every instrument and timeframe that an enabled alert needs. When a candle closes with a
matching signal, it sends the alert to the destinations chosen under **Send to**: Phone, Email, Discord or Webhook.
Each alert fires at most once per candle. **Phone** needs no setup. In an installed build with notifications allowed,
the server sends it as an Expo push notification, so it arrives even when the app is closed. Without push (for
example in Expo Go), the app checks the server every 15 seconds while it is open and shows the notification itself.
Every fired alert is also listed under **All alerts → Recent alerts**.

**Design.** Colors, radii and component styles come from gainzalgo.com's own stylesheet: the `--calc-*`, `--gz-pop-*`
and `--field-*` variables (background `#050508`, accent `#53f445`, border `#1e1e28`, and so on). See
[src/constants/theme.ts](src/constants/theme.ts). The typeface is Inter, as on the site. On phones, the site puts
Replay, Add alert and Trading under **Chart options**, and opens popovers as bottom sheets with 22px corners and a
green hairline border. The app does the same: a top bar with the indicator pill and a Chart options button, a
one-line OHLC legend, the timeframe tiles grouped by Minutes, Hours, Days, Weeks and Months, the "Alert: … on …"
popup, and the docked replay bar (select a bar, play, step back, step forward, jump to real time, speed, counter,
hide, exit). The chart uses the site's colors: background `#0a0a0d`, grid `#22252e`, up `#2ee6a8`, down `#ff4d6d`.
The app icon, the launch screen and the logo in the chart's bottom-left corner use GainzAlgo's
own mark: the three bars from the site's `icon.svg` (`#00B822`) and its "GainzAlgo" wordmark (Inter Bold). As on the site,
the chart logo links to the GainzAlgo V2 page; TradingView, whose Lightweight Charts draws the chart, is credited
at the bottom of Chart options. The site's pill reads "GainzAlgo V2 Alpha"; here it reads "EMA 9/21 Signals", because that is what drives the
markers and alerts.

In development builds, a link can open a given screen, which helps when taking screenshots:
`xcrun simctl openurl booted "exp://127.0.0.1:8081/--/?demo=options"`. The values are `options`, `alerts`,
`alerts-all`, `destinations`, `pick`, `replay`, `trading`, `interval-menu` and `intrabar` (replay playing at a 1m update interval). Release builds ignore it.

**Security.** Each phone registers with the server and gets a random token, kept in the device keychain or
keystore (`expo-secure-store`). The server stores only a hash of that token. Webhook URLs never return to the
app: the app sees a masked form. A webhook must be public HTTPS; the server resolves the host and refuses private or
loopback addresses. Discord posts set `allowed_mentions: { parse: [] }`, so alert text can't ping `@everyone`.

## Run it locally

Requirements: Node.js 22+, npm, and Expo Go or a simulator.

```bash
npm install
npm install --prefix backend
cp .env.example .env
cp backend/.env.example backend/.env
```

1. Find your computer's LAN IP (macOS: `ipconfig getifaddr en0`; Linux: `hostname -I`).
2. In `.env`, set `EXPO_PUBLIC_API_BASE_URL=http://<LAN-IP>:8787`. For an Android emulator use `http://10.0.2.2:8787`;
   for the iOS simulator, `http://localhost:8787`.
3. In `backend/.env`, set `PUBLIC_BASE_URL` to the same URL. Email confirmation links use it, so it must open on the phone.
4. Start the server, then the app:

```bash
npm run server          # terminal A, prints "Alert server listening on 8787"
npx expo start          # terminal B, scan the QR code with Expo Go
```

Restart Expo after you change `.env`.

## API keys and secrets

No secrets are committed. `.env`, `backend/.env` and `backend/data/` are gitignored; only the `.example` files are
in the repository.

| Where | Name | What it is |
|---|---|---|
| `.env` (app) | `EXPO_PUBLIC_API_BASE_URL` | Alert server URL. Bundled into the app, so it is **not** a secret. |
| `backend/.env` | `PUBLIC_BASE_URL` | Public origin of the server, used in email links. |
| `backend/.env` | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Mail account for confirmation and alert emails. `SMTP_PASS` is **secret**. Email is off until `SMTP_HOST` and `SMTP_FROM` are set. |
| `backend/.env` | `DATA_FILE` | Optional path of the JSON store. Default `backend/data/store.json`. |
| `backend/.env` | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional. Keeps the store in Upstash Redis on hosts whose disk is wiped on restart. The token is **secret**. |
| EAS file variable | `GOOGLE_SERVICES_JSON` | Firebase `google-services.json` for Android push. Not committed; [app.config.js](app.config.js) reads it, or `./google-services.json` locally. |
| EAS credentials | Firebase service account key | Lets Expo deliver Android push (FCM V1). Uploaded with `eas credentials`; never in the repo. |

For Gmail, turn on 2-Step Verification, create an **App password** at
[myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) and use it as `SMTP_PASS` (not your
normal password). Gmail sends to any address, up to about 500 emails a day.

Discord and webhook URLs are not configuration: each user adds their own in the app under **Destinations**, and
the server keeps them in `DATA_FILE`. Binance market data needs no key.

## Deploy the alert server

Installed builds need the server at a public **HTTPS** URL. Release builds don't allow plain `http://`.

The demo server runs at **https://gainzalgo.alwaysdata.net** ([health](https://gainzalgo.alwaysdata.net/api/health)),
and the APK is built against it.

- **alwaysdata (free, no card; what the demo uses):** a Node.js site running the server straight from a clone.
  1. Create a free Redis database at [console.upstash.com](https://console.upstash.com) and copy its REST URL and
     token, so the data survives restarts.
  2. Over SSH: `git clone` this repo, then `cd gainzalgo_mobile_demo/backend && npm ci`.
  3. In **Web → Sites**, set the site to **Node.js** with the command
     `/home/<account>/gainzalgo_mobile_demo/backend/node_modules/.bin/tsx src/index.ts`, the working directory
     `gainzalgo_mobile_demo/backend`, and `PUBLIC_BASE_URL`, the `SMTP_*` and `UPSTASH_REDIS_REST_*` values as
     environment variables. alwaysdata supplies `PORT` and listens on `::`, which the server already does.
  4. In **Advanced → Scheduled tasks**, have it open `https://<account>.alwaysdata.net/api/health` every 5 minutes.
  5. To update: `git pull` over SSH, then restart the site.
- **Render (free plan, may ask for a card):** `render.yaml` deploys [backend/Dockerfile](backend/Dockerfile) on the free plan.
  1. Create a free Redis database at [console.upstash.com](https://console.upstash.com) and copy its REST URL and
     token. The free plan wipes the disk on every restart, so the server keeps its data there.
  2. In Render, create a **Blueprint** from the repo. Set `PUBLIC_BASE_URL` to the service URL, and fill in the
     `SMTP_*` and `UPSTASH_REDIS_REST_*` values.
  3. The free plan sleeps after 15 minutes without requests, which would stop alerts. Create a free monitor at
     [cron-job.org](https://cron-job.org) or [UptimeRobot](https://uptimerobot.com) that opens
     `https://<service>.onrender.com/api/health` every 10 minutes.
- **Anywhere with Docker:** `docker build -t gainzalgo-alerts .` (the root [Dockerfile](Dockerfile)), then
  `docker run -p 8787:8787 --env-file backend/.env -v gz-data:/app/backend/data gainzalgo-alerts`.

Without `UPSTASH_REDIS_REST_*` the data is kept in `backend/data/store.json`: mount a disk there on hosts whose disk
is temporary. The Upstash copy holds device records, alert email addresses and webhook URLs; it is sent over HTTPS
and only the server has the token.

## Build the APK and IPA

```bash
npx eas-cli login
npx eas-cli env:create --name EXPO_PUBLIC_API_BASE_URL --value https://<your-server> --environment preview --environment production --visibility plaintext
npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview --environment production --visibility secret
npx eas-cli credentials -p android                  # Google Service Account → FCM V1 → upload the Firebase key
npx eas-cli build -p android --profile preview      # .apk, installs on any Android phone
npx eas-cli build -p ios --profile production       # .ipa for TestFlight (needs an Apple Developer account)
npx eas-cli submit -p ios --profile production      # upload to TestFlight, then share a public link
```

- **iOS:** an `.ipa` from the `preview` profile installs only on devices registered to the Apple team (ad hoc).
  For reviewers, use the `production` profile with TestFlight, or register their device IDs first.
  `--profile ios-simulator` makes a simulator build.
- **Push notifications:** these need the EAS project id (in `app.json`), APNs credentials (EAS creates them during
  the iOS build), and for Android a Firebase project: `GOOGLE_SERVICES_JSON` plus the FCM V1 key above. Without push,
  alerts still go to Email, Discord and Webhook, and they show in the app while it is open.

## Tests

```bash
npm test            # 24 tests: replay and update interval, intrabar rebuild (live), paper trading, signals,
                    # reconnect merge, Binance mirror (live), alert server API, webhook safety,
                    # alert engine, signal watcher incl. outage recovery, Upstash copy
npm run typecheck   # app and server
```

`tests/market.test.ts` calls the live Binance endpoints, so it needs a network connection.

## Project layout

```
shared/       Code used by both app and server: alert types, demo signal engine
src/app/      The single screen (expo-router)
src/components/  Chart header, chart WebView, Chart options, alerts/ (sheet and tabs), replay/ (bar, trading, result)
src/hooks/    useMarketData (REST + WebSocket), useReplay (playback + paper trading), useAlerts (server sync)
src/services/ Binance REST/WebSocket clients, alert-server client, notifications
backend/src/  Express API, JSON store, signal watcher, alert engine, delivery (email, Discord, webhook, Expo push)
```

## Known limitations

- Signals are the EMA 9/21 stand-in described above, not GainzAlgo V2 Alpha.
- The chart shows one pair (BTC/USDT from Binance; gainzalgo.com's BTC chart uses Coinbase BTC/USD, so prices
  differ slightly). Alerts can watch any Binance USDT pair added under **All alerts**.
- Paper trades exist only during a replay session, and closing Replay discards them. When one candle reaches both
  TP and SL, the stop-loss is assumed to fill first.
- The server is a single process with a JSON file store. That suits this demo; more users would need a database.
