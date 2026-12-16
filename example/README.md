# react-native-grow-wallet example

An Expo app that runs the library straight from [`../src`](../src), with a small backend that creates payments on Grow's sandbox. Library docs: [the main README](../README.md).

## Run

```bash
cd ..
npm install             # library dev dependencies
cd example
npm install
npm run server          # backend on :5180 (sandbox = Grow docs' sandbox IDs)
npx expo start --ios    # or: npx expo start --web
```

Note for a real phone: set `EXPO_PUBLIC_API_URL=http://<your-mac-LAN-ip>:5180`.

The app imports `react-native-grow-wallet` like any app would. `metro.config.js` points that import at `../src` and keeps a single copy of React. `package.json` sets `expo.autolinking.nativeModulesDir` to `..`, so the library's Google Pay module is linked.

### Android with Google Pay (development build)

Google Pay uses the library's native module, so it does not run in Expo Go. With the phone connected over USB (USB debugging on):

```bash
npm run server
EXPO_PUBLIC_API_URL=http://<your-mac-LAN-ip>:5180 npx expo run:android --device
```

In Expo Go, on iOS and on the web the Google Pay button is simply not shown.

## Sandbox / production flag

| Where | Flag | Effect |
|---|---|---|
| App | `EXPO_PUBLIC_GROW_ENV=sandbox\|production` (default `sandbox`) | Grow client env `SANDBOX` / `PRODUCTION`. Development builds also show a toggle. |
| Server | `GROW_ENV=sandbox\|production` | Default env when the app sends none |
| Server | `GROW_ALLOWED_ENVS=production` | Which envs the app may ask for. **Set this to `production` only in production.** |
| Server | `GROW_SANDBOX_*`, `GROW_PRODUCTION_*` (`SERVER`, `USER_ID`, `PAGE_CODE`) | Host and credentials per env |

Hosts:

| | Sandbox | Production |
|---|---|---|
| Server API (`createPaymentProcess`) | `https://sandbox.meshulam.co.il/api/light/server/1.0` | `https://secure.meshulam.co.il/api/light/server/1.0` |
| Wallet API (the sheet) | `https://sandbox.meshulam.co.il/api/light/web/1.0` | `https://secure.meshulam.co.il/api/light/web/1.0` |

Override the wallet API with the provider's `apiBaseUrl`. PayBox hosts come from Grow's SDK config. Sandbox falls back to the example IDs published in Grow's docs; production needs your own IDs.

```bash
GROW_PRODUCTION_USER_ID=... GROW_PRODUCTION_PAGE_CODE=... npm run server
EXPO_PUBLIC_GROW_ENV=production npx expo start --ios
```

## Notes from testing

- `grow-headless.js` uses Grow's **undocumented** client endpoints (`/api/light/web/1.0`). Grow can change them in any SDK release, so get Grow's OK before shipping.
- Fulfil orders from your server's `notifyUrl` webhook plus `approveTransaction` (`GROW_NOTIFY_URL`), not from the in-app `onSuccess`.
- Bank transfer and PayBox run against the sandbox (start, status polling, cancel). A sandbox bank transfer to a made-up account is rejected by the bank (`payment_status 2`). The account still has to pass the bank checksum first (for example bank 12, branch 60, account 100001). A real approval needs a real test account from Grow.
- Requests to Grow are sent without cookies (`credentials: 'omit'`), as a browser does for Grow's web SDK. With React Native's default (cookies on), Grow began answering error 714 (access blocked) after a few sessions.
- PayBox cancel sends only `l`. With the full request body Grow refuses it ("payment type does not match number of payments").
- PayBox on mobile: the wallet opens the PayBox transaction up front (`StartPayBoxProcess`) and, like Grow's SDK, hides PayBox when Grow refuses it. Grow's sandbox currently refuses it with error 1685 (PayBox identification failed), so PayBox does not show.
- Bit return to the app: tested on iPhone in Expo Go against Grow's sandbox, which uses the real Bit app; Bit opened the app. Not documented by Grow or Bit, so ask Grow to confirm it stays supported. The return URL carries the Bit payment id (`?grow_bit=<id>`). If the OS closed the app while the customer was in Bit, the reopened app reads that id and finishes the payment the way Grow's finish page does (`setBitPayment?bit_payment_id=<id>&zone=return`), then shows the result and fires `onSuccess` / `onError`. Still fulfil orders from the `notifyUrl` webhook. In development, a JS reload replays the launch URL, so the same id may be finished twice (an error screen); a real launch does not.
- The card success message (`postMessage`, forwarded from the WebView) has not been tested with a real card yet.
- Google Pay environment: Grow's draw says `PRODUCTION` even on its sandbox. With `environment="SANDBOX"` the modal uses Google's `TEST` environment (Google's test cards, no real card); override with the provider's `googlePayEnvironment` prop. Google's `PRODUCTION` environment in a native app needs the app (package name + signing key) approved in the Google Pay & Wallet Console for Grow's merchant ID, which only Grow can arrange. The web SDK's `authJwt` / `merchantOrigin` are web-only and are not sent.
