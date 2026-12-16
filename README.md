# react-native-grow-wallet

A native payment sheet for [Grow](https://grow.business) (Meshulam) wallet payments in React Native and Expo apps: credit card, Bit, PayBox, bank transfer and Google Pay. Hebrew, right to left, and no WebView except Grow's own hosted card form.

> **Unofficial.** This package is not made, endorsed or supported by Grow / Meshulam. It calls the same client endpoints Grow's web wallet SDK calls, which Grow does not document and may change at any time. Confirm with Grow before using it in production.

## Install

```bash
npm install react-native-grow-wallet react-native-svg react-native-webview
```

```bash
yarn add react-native-grow-wallet react-native-svg react-native-webview
```

In an Expo app, let Expo pick the peer versions that match your SDK:

```bash
npx expo install react-native-grow-wallet react-native-svg react-native-webview
```

In a plain React Native app, install the iOS pods afterwards:

```bash
cd ios && pod install
```

### What works where

| | Card, Bit, PayBox, bank transfer | Google Pay (Android) |
|---|---|---|
| Expo, development or production build | ✅ | ✅ |
| Expo Go | ✅ | – (needs native code) |
| Plain React Native | ✅ | – |
| Plain React Native with Expo modules (`npx install-expo-modules`) | ✅ | ✅ |

Google Pay ships as an optional native module. Where it can't load, the Google Pay button is simply not shown; nothing else changes. Apple Pay is not supported.

## How it fits together

1. **Your server** creates the payment with Grow's server API (`createPaymentProcess`, using your `userId` and `pageCode`) and returns its `authCode` to the app. Grow blocks this call from browsers and apps, and your credentials must stay on the server. [`example/server/index.mjs`](example/server/index.mjs) is a working example.
2. **The app** opens the sheet with that `authCode`. The customer picks a method and pays inside the sheet.
3. **Your server** fulfils the order from Grow's `notifyUrl` webhook (then `approveTransaction`), not from the in-app `onSuccess`.

## Usage

```tsx
import { GrowWalletProvider, useGrowWallet } from "react-native-grow-wallet";

export default function App() {
  return (
    <GrowWalletProvider
      environment="SANDBOX" // or "PRODUCTION"
      cardParentOrigin="https://localhost"
      returnUrl="myapp://grow-return" // so Bit returns to your app
      events={{
        onSuccess: (r) => console.log("paid", r.data.confirmation_number),
        onError: (r) => console.log("error", r.message),
      }}
    >
      <Checkout />
    </GrowWalletProvider>
  );
}

function Checkout() {
  const { renderPaymentOptions } = useGrowWallet();
  const pay = async () => {
    const { authCode } = await fetch("https://your.server/create-payment", { method: "POST" }).then((r) => r.json());
    await renderPaymentOptions(authCode);
  };
  return <Button title="Pay" onPress={pay} />;
}
```

### `GrowWalletProvider` props

| Prop | Required | What it does |
|---|---|---|
| `environment` | ✅ | `"SANDBOX"` or `"PRODUCTION"`. Must match the Grow environment your server created the payment in. |
| `cardParentOrigin` | ✅ | Origin the card form runs under. The card WebView loads with it as its base URL, and it is sent to Grow as `parent_domain`. `"https://localhost"` works for testing. |
| `returnUrl` | | Your app's own URL. After the customer approves in Bit, Bit opens it instead of Grow's web finish page. See [Bit return](#bit-returning-to-your-app). |
| `events` | | Callbacks, see [Events](#events). |
| `googlePayEnvironment` | | `"TEST"` or `"PRODUCTION"` for Google's sheet. Default: `TEST` on `SANDBOX`, Grow's value on `PRODUCTION`. |
| `apiBaseUrl` | | Grow wallet API base URL. Default: `https://sandbox.meshulam.co.il/api/light/web/1.0` (sandbox), `https://secure.meshulam.co.il/api/light/web/1.0` (production). |
| `log` | | `(message, data) => void` for debugging requests and events. |

`useGrowWallet()` returns `{ renderPaymentOptions(authCode), close() }`.

### Bit returning to your app

Without `returnUrl`, Bit sends the customer to Grow's web page after approval. With it, Bit opens your app, and the sheet finishes the payment itself. That works even if the system closed your app while the customer was in Bit.

1. Give your app a URL scheme:
   - **Expo:** `"scheme": "myapp"` in `app.json`, then `returnUrl={Linking.createURL("grow-return")}` from `expo-linking`. That gives `exp://…` in Expo Go and `myapp://grow-return` in builds.
   - **Plain React Native:** register `myapp` in iOS `Info.plist` (`CFBundleURLTypes`) and in an Android `intent-filter`, then pass `returnUrl="myapp://grow-return"`.
2. If your app uses a router (Expo Router, React Navigation linking), make it ignore the `grow-return` path, or add an empty screen for it.

Tested with the real Bit app against Grow's sandbox. Neither Grow nor Bit documents this, so confirm it with Grow.

### Events

They follow Grow's web SDK:

- `onSuccess({ status: 1, data })`, where `data` is `{ payment_sum, full_name, payment_method, number_of_payments, confirmation_number, masav_reference }` (`masav_reference` for bank transfer only).
- `onFailure({ status: 0, message })` only when the wallet cannot open. Any failure after that is `onError`. Messages are Grow's own.
- `onTimeout` when the session's time runs out, but only while no payment is under way. A payment in progress can still succeed.
- `onPaymentStart`, `onPaymentCancel`, `onWalletChange` (`"open"` / `"close"`).

During a Bit, PayBox or bank-transfer payment, closing the sheet asks first with Grow's "ביטול עסקה" screen, as the web SDK does.

## Payment methods

| Method | In the sheet |
|---|---|
| Credit card | Grow's hosted card form in a WebView. Card digits never touch your app. Installments when the page allows them. |
| Bit | Opens the Bit app, checks the status, and updates itself. |
| PayBox | Opens the PayBox app, checks the status. |
| Bank transfer | Bank and branch pickers from Grow's lists, account details, then a request the customer approves in their bank app. |
| Google Pay | Android only, through Google's native sheet, when Google says the device is ready. |

Which methods show is decided by the Grow page and `createPaymentProcess` (`transactionTypes`). Text comes from Grow's own strings, in Hebrew. On tablets the method buttons show as a two-column grid.

More detail on each method, installments, customer fields and texts: [docs/BEHAVIOR.md](docs/BEHAVIOR.md).

## UI-free client

To draw your own UI, use the client the sheet runs on:

```ts
import { createGrowWallet, PaymentType } from "react-native-grow-wallet";

const wallet = createGrowWallet({ environment: "SANDBOX", platform: "iphone", events: { onSuccess } });
const info = await wallet.open(authCode); // sum, methods, banks, fields...
const { link } = await wallet.payBit();   // open link with Linking.openURL
```

Types are in [`src/grow-headless.d.ts`](src/grow-headless.d.ts). The wire protocol is described in [`docs/GROW-PROTOCOL.md`](docs/GROW-PROTOCOL.md).

## Caveats

- Grow's client endpoints are **undocumented** and may change with any Grow SDK release.
- Fulfil orders from your server's `notifyUrl` webhook, not from `onSuccess`.
- Google Pay `PRODUCTION` in a native app needs your app approved in Google's Pay & Wallet Console for Grow's merchant ID, which only Grow can arrange.
- PayBox on phones is refused by Grow's sandbox at the moment (error 1685), so it doesn't show there.
- The card form's success message has not been tested with a real card yet.

## Development

```bash
npm install            # library dev dependencies
cd example && npm install && cd ..
npm run typecheck
npm test               # client tests against a fake Grow (no network)
npm run build          # compiles src/ to lib/
```

- [`example/`](example) is an Expo app that runs the library from `src/` with a small backend on Grow's sandbox. See [its README](example/README.md).
- [`lab/`](lab) is a browser page for trying the UI-free client next to Grow's own web SDK: `node lab/server.mjs`.
- `npm pack` builds and packs exactly what gets published.

### Releasing

GitHub Actions runs CI ([`ci.yml`](.github/workflows/ci.yml)) on every push and pull request: library typecheck, tests and a dry-run pack, plus the example's typecheck and lint.

Pushing a version tag publishes to npm ([`publish.yml`](.github/workflows/publish.yml)): CI runs again, the tag must match `package.json`, then `npm publish` runs through [npm trusted publishing](https://docs.npmjs.com/trusted-publishers), so no npm token is stored in GitHub and each release carries a provenance statement.

```bash
npm version patch          # or minor / major / prerelease --preid beta
git push --follow-tags
```

Pre-release versions (`1.2.0-beta.1`) are published under the `next` dist-tag; everything else under `latest`.

## License

[MIT](LICENSE)
