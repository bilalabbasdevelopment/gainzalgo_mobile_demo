# GainzAlgo mobile demo

A React Native (Expo) chart for **BTC/USDT** with Replay and Alerts. It follows the GainzAlgo chart screen: dark surface, green and red candles, a compact toolbar, candle replay, and the three-tab alerts panel. There is no login and no extra screens.

The proprietary GainzAlgo buy/sell indicator is **not** included. No public signal API was available, and the app does not invent BUY, SELL, take-profit, or stop-loss labels. `src/indicators/gainzAlgo.ts` is the only integration point. A real provider would implement `SignalProvider.getSignals` against GainzAlgo's engine.

## What is included

- Historical candles from `https://api.binance.com/api/v3/klines`
- Live updates from `wss://stream.binance.com:9443/ws/btcusdt@kline_<interval>`
- Timeframes: 1m, 5m, 15m, 1h, 4h, 1d
- Volume bars, scroll, and pinch zoom (Lightweight Charts 4.2.3 inside a WebView)
- Replay that hides every candle after the selected bar, then reveals them with play, pause, step, speed, and exit
- Price alerts (crosses above, crosses below, reaches) on real prices
- Local notifications while the app is open
- Email confirmation and Discord delivery through the Express server

Binance public market data does not need an API key.

## Setup

Requirements: Node.js 22, npm, and the Expo Go app on a phone (or a simulator).

```bash
npm install
npm install --prefix backend
cp .env.example .env
cp backend/.env.example backend/.env
```

Start the alert server in one terminal:

```bash
npm run server
```

Start the app in another:

```bash
npx expo start
```

- Android: press `a`, or scan the QR code with Expo Go. For a physical device, set `EXPO_PUBLIC_API_BASE_URL` to your computer's LAN address, for example `http://192.168.1.20:8787`. The Android emulator should use `http://10.0.2.2:8787`.
- iOS: press `i` on macOS, or scan the QR code with the Camera app / Expo Go. The iOS simulator can use `http://localhost:8787`. A physical iPhone must use the LAN address.

This Linux machine can run the Metro bundler and Expo Go on Android. An iOS Simulator requires Xcode on a Mac. Cloud builds do not.

## Environment variables

Mobile (`.env`):

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | Alert server base URL. This value is public once the app is built. It is not a secret. |

Server (`backend/.env`):

| Name | Purpose |
|---|---|
| `PORT` | Server port. Default `8787`. |
| `PUBLIC_BASE_URL` | Public origin used inside email confirmation links. |
| `SMTP_HOST` | SMTP server. Email is not sent when this is empty. |
| `SMTP_PORT` | Usually `587`. |
| `SMTP_SECURE` | `true` for port 465. |
| `SMTP_USER` / `SMTP_PASS` | Mailbox credentials. Leave empty for an open relay. Never commit these. |
| `SMTP_FROM` | From address. Required together with `SMTP_HOST` before any email is treated as sent. |

Do not put a Discord webhook in the server env file. The user pastes it in Destinations. The app sends that URL to `POST /api/alerts/dispatch`, and only the server calls Discord. The URL stays out of git. `.env` is gitignored.

Anything prefixed with `EXPO_PUBLIC_` is bundled into the app and is not secret. SMTP passwords and webhook URLs must stay on the server.

## Alerts

**This chart** stores up to 20 USDT instruments, starting with BTC/USDT. Search uses Binance `exchangeInfo`. Save writes the list to AsyncStorage.

**All alerts** creates, edits, enables, disables, and deletes price rules. A crossing fires once. It can fire again only after price moves back across the level. The same symbol, condition, and price cannot be saved twice.

**Destinations** sends a confirmation email only when SMTP accepts it. The screen does not show success on a failure. Discord is saved only after a test message is accepted. Local notifications still fire with no destination configured.

### Background monitoring

The alert check runs in the app while it is open, using Binance mini-ticker prices. Expo Notifications shows a local notification at that moment.

Android and iOS will suspend or kill a backgrounded app. This project does **not** run a server-side price watcher, so alerts are not reliable after the app leaves the foreground. A production setup would keep the Express process subscribed to Binance and send the notification itself.

## Replay

1. Tap Replay.
2. The hint says to tap a candle. Esc to cancel dismisses it.
3. Candles after that bar are removed from the chart. The live socket is disconnected for the whole replay.
4. Play, pause, step backward, step forward, jump back to the selected bar, and cycle speed (0.5x through 10x).
5. The counter is the current bar over the loaded history.
6. Exit restores the full series and reconnects the live stream.

## Scripts

```bash
npm test          # replay, alert, Binance, and server tests
npm run typecheck
npm run server
npx expo start
```

## EAS builds

Install the EAS CLI and sign in once (`npx eas-cli login`). `eas.json` defines a preview profile that produces an Android APK.

```bash
npx eas-cli build -p android --profile preview
npx eas-cli build -p ios --profile preview
```

iOS builds need an Apple Developer account. Set `EXPO_PUBLIC_API_BASE_URL` in the EAS environment for the build if the phone should reach a deployed alert server. Do not put SMTP or Discord secrets in that environment; those belong only on the server.

## Tests that were run

Logic tests cover hidden replay candles, playhead movement, speed delay, live candle updates, crossing rules, duplicate suppression, and destination validation.

Market tests call Binance for every timeframe and open the `btcusdt@kline_5m` socket, then close it and wait for the client to reconnect.

Server tests check that email confirmation returns an error when SMTP is unset, that a non-Discord URL is rejected, and that a delivery with no destination is not reported as success. A real Discord post runs only when `DISCORD_WEBHOOK_URL` is set in the environment for that test run. It is not stored in the repo.

The chart UI was not exercised on a physical Android or iOS device in this environment. Use Expo Go for that pass.
