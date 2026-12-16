<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://orcanixr-d.github.io/react-native-grow-wallet/logo-dark.svg">
  <img src="https://orcanixr-d.github.io/react-native-grow-wallet/logo.svg" width="56" height="56" alt="">
</picture>

# react-native-grow-wallet

**Grow payments, native in your app.**

A payment sheet for [Grow](https://grow.business) (Meshulam) built from React Native views.<br>
Credit card, Bit, PayBox, bank transfer and Google Pay, in Hebrew, with the same events as Grow's web SDK.

[![npm](https://img.shields.io/npm/v/react-native-grow-wallet?style=flat-square&color=111111&label=npm)](https://www.npmjs.com/package/react-native-grow-wallet)
[![CI](https://img.shields.io/github/actions/workflow/status/OrcanixR-D/react-native-grow-wallet/ci.yml?branch=main&style=flat-square&label=ci)](https://github.com/OrcanixR-D/react-native-grow-wallet/actions/workflows/ci.yml)
[![types](https://img.shields.io/npm/types/react-native-grow-wallet?style=flat-square&color=111111)](src/index.ts)
[![license](https://img.shields.io/npm/l/react-native-grow-wallet?style=flat-square&color=111111)](LICENSE)
[![docs](https://img.shields.io/badge/docs-website-0a7a55?style=flat-square)](https://orcanixr-d.github.io/react-native-grow-wallet/)

`iOS` · `Android` · `Expo` · `React Native`

**[Documentation](https://orcanixr-d.github.io/react-native-grow-wallet/)** · [Getting started](https://orcanixr-d.github.io/react-native-grow-wallet/guide/getting-started) · [API](https://orcanixr-d.github.io/react-native-grow-wallet/api/provider) · [Changelog](CHANGELOG.md)

<br>

<table>
  <tr>
    <td align="center" valign="top"><img src="website/public/images/phone.png" width="260" alt="Payment sheet on iPhone"></td>
    <td align="center" valign="top"><img src="website/public/images/tablet.png" width="460" alt="Payment sheet on iPad, two payment methods per row"></td>
  </tr>
  <tr>
    <td align="center"><sub>Phone</sub></td>
    <td align="center"><sub>Tablet</sub></td>
  </tr>
</table>

</div>

> **Unofficial.** Not made, endorsed or supported by Grow / Meshulam. It calls the client endpoints Grow's web wallet SDK calls, which Grow does not document and may change at any time. Check with Grow before going to production.

## Features

- **Native views, hosted card form.** The sheet is React Native. The only WebView is Grow's own card form, so card numbers never pass through your code.
- **Every wallet method.** Card with installments, Bit, PayBox, bank transfer, and Google Pay on Android. Your Grow page decides which ones appear.
- **Bit returns to your app.** Give it a `returnUrl` and the sheet finishes the payment when Bit sends the customer back, even if the system closed your app.
- **The web SDK's events.** `onSuccess`, `onFailure`, `onError`, `onTimeout` and the rest, with the same shapes and Grow's own messages.
- **Hebrew, right to left.** Grow's texts, button art and button order. Two methods per row; an odd one out takes the whole row.
- **Expo or bare React Native.** Runs in Expo Go, development builds and plain React Native. Google Pay is an optional native module.
- **Typed.** Written in TypeScript, with declarations included.
- **UI-free client.** Build your own interface on the same protocol.

## Contents

- [Installation](#installation)
- [How it fits together](#how-it-fits-together)
- [Quick start](#quick-start)
- [API](#api)
- [Bit returning to your app](#bit-returning-to-your-app)
- [Payment methods](#payment-methods)
- [Platform support](#platform-support)
- [UI-free client](#ui-free-client)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)

## Installation

```bash
npm install react-native-grow-wallet react-native-svg react-native-webview
```

```bash
yarn add react-native-grow-wallet react-native-svg react-native-webview
```

In an **Expo** app, let Expo pick the peer versions that match your SDK:

```bash
npx expo install react-native-grow-wallet react-native-svg react-native-webview
```

In a **plain React Native** app, install the iOS pods afterwards:

```bash
cd ios && pod install
```

## How it fits together

```mermaid
sequenceDiagram
    participant App
    participant Server as Your server
    participant Grow
    App->>Server: Start checkout
    Server->>Grow: createPaymentProcess (userId, pageCode)
    Grow-->>Server: authCode
    Server-->>App: authCode
    App->>Grow: Payment sheet: customer picks a method and pays
    Grow->>Server: notifyUrl webhook
    Server->>Grow: approveTransaction
```

1. **Your server** creates the payment with Grow's server API and returns its `authCode`. Grow blocks this call from browsers and apps, and your credentials must stay on the server. See the [example server](example/server/index.mjs).
2. **The app** opens the sheet with that `authCode`.
3. **Your server** fulfils the order from Grow's `notifyUrl` webhook, not from the in-app `onSuccess`.

## Quick start

```tsx
import { Button } from "react-native";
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
    const { authCode } = await fetch("https://your.server/create-payment", {
      method: "POST",
    }).then((r) => r.json());
    await renderPaymentOptions(authCode);
  };

  return <Button title="Pay" onPress={pay} />;
}
```

## API

### `<GrowWalletProvider>`

| Prop | Type | Required | Description |
|---|---|:---:|---|
| `environment` | `"SANDBOX" \| "PRODUCTION"` | Yes | Must match the Grow environment your server created the payment in. |
| `cardParentOrigin` | `string` | Yes | Origin the card form runs under. The card WebView loads with it as its base URL, and it is sent to Grow as `parent_domain`. `"https://localhost"` works for testing. |
| `returnUrl` | `string` | | Your app's own URL. After the customer approves in Bit, Bit opens it instead of Grow's web finish page. See [Bit returning to your app](#bit-returning-to-your-app). |
| `events` | `GrowEvents` | | Callbacks, see [Events](#events). |
| `googlePayEnvironment` | `"TEST" \| "PRODUCTION"` | | Environment for Google's sheet. Default: `TEST` on `SANDBOX`, Grow's value on `PRODUCTION`. |
| `apiBaseUrl` | `string` | | Grow wallet API base URL. Default: `https://sandbox.meshulam.co.il/api/light/web/1.0` (sandbox) or `https://secure.meshulam.co.il/api/light/web/1.0` (production). |
| `log` | `(message, data) => void` | | Logs requests and events, for debugging. |

### `useGrowWallet()`

| Returns | Description |
|---|---|
| `renderPaymentOptions(authCode)` | Opens the sheet for a payment your server created. |
| `close()` | Closes the sheet. |

### Events

They follow Grow's web SDK:

| Event | When |
|---|---|
| `onSuccess({ status: 1, data })` | The payment went through. `data` is `{ payment_sum, full_name, payment_method, number_of_payments, confirmation_number, masav_reference }` (`masav_reference` for bank transfer only). |
| `onFailure({ status: 0, message })` | The wallet could not open. |
| `onError({ status: 0, message })` | Any failure after the wallet opened. Messages are Grow's own. |
| `onTimeout({ status: 0, message })` | The session's time ran out while no payment was under way. A payment in progress can still succeed. |
| `onPaymentStart`, `onPaymentCancel` | A payment started, or the customer cancelled it. |
| `onWalletChange("open" \| "close")` | The sheet opened or closed. |
| `onTick(secondsLeft)` | Every second, with the session time left. |

During a Bit, PayBox or bank-transfer payment, closing the sheet asks first with Grow's "ביטול עסקה" screen, as the web SDK does.

## Bit returning to your app

Without `returnUrl`, Bit sends the customer to Grow's web page after approval. With it, Bit opens your app, and the sheet finishes the payment itself. That works even if the system closed your app while the customer was in Bit.

1. Give your app a URL scheme:
   - **Expo:** `"scheme": "myapp"` in `app.json`, then `returnUrl={Linking.createURL("grow-return")}` from `expo-linking`. That gives `exp://…` in Expo Go and `myapp://grow-return` in builds.
   - **Plain React Native:** register `myapp` in iOS `Info.plist` (`CFBundleURLTypes`) and in an Android `intent-filter`, then pass `returnUrl="myapp://grow-return"`.
2. If your app uses a router (Expo Router, React Navigation linking), make it ignore the `grow-return` path, or add an empty screen for it.

Tested with the real Bit app against Grow's sandbox. Neither Grow nor Bit documents this, so confirm it with Grow.

## Payment methods

| Method | In the sheet |
|---|---|
| Credit card | Grow's hosted card form in a WebView. Installments when the page allows them. |
| Bit | Opens the Bit app, checks the status, and updates itself. |
| PayBox | Opens the PayBox app and checks the status. |
| Bank transfer | Bank and branch pickers from Grow's lists, account details, then a request the customer approves in their bank app. |
| Google Pay | Android only, through Google's native sheet, when Google says the device is ready. |

Which methods show is decided by the Grow page and `createPaymentProcess` (`transactionTypes`). More on each method, installments, customer fields and texts: [docs/BEHAVIOR.md](docs/BEHAVIOR.md).

## Platform support

| | Card, Bit, PayBox, bank transfer | Google Pay (Android) |
|---|:---:|:---:|
| Expo, development or production build | Yes | Yes |
| Expo Go | Yes | – (needs native code) |
| Plain React Native | Yes | – |
| Plain React Native with Expo modules (`npx install-expo-modules`) | Yes | Yes |

Where Google Pay can't load, its button is simply not shown; nothing else changes. Apple Pay is not supported.

## UI-free client

To draw your own UI, use the client the sheet runs on:

```ts
import { createGrowWallet, PaymentType } from "react-native-grow-wallet";

const wallet = createGrowWallet({ environment: "SANDBOX", platform: "iphone", events: { onSuccess } });
const info = await wallet.open(authCode); // sum, methods, banks, fields...
const { link } = await wallet.payBit();   // open link with Linking.openURL
```

Types are in [`src/grow-headless.d.ts`](src/grow-headless.d.ts). The wire protocol is described in [`docs/GROW-PROTOCOL.md`](docs/GROW-PROTOCOL.md).

## Known limitations

- Grow's client endpoints are **undocumented** and may change with any Grow SDK release.
- Fulfil orders from your server's `notifyUrl` webhook, not from `onSuccess`.
- Google Pay `PRODUCTION` in a native app needs your app approved in Google's Pay & Wallet Console for Grow's merchant ID, which only Grow can arrange.
- In Grow's sandbox, a Google Pay payment made with Google's `TEST` cards is refused at the charge step (error 103, "נא לפנות למנהל מערכת 3144*"). The Google Pay sheet itself opens and works.
- In Grow's sandbox, a bank transfer to the simulator bank (41) is accepted, but Grow never returns the bank's link, so the sheet waits until the customer cancels. Grow's own web sheet does the same.
- The card form's success message has not been tested with a real card yet.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues: [SECURITY.md](SECURITY.md).

```bash
npm install            # library dev dependencies
cd example && npm install && cd ..
npm run typecheck
npm test               # client tests against a fake Grow (no network)
npm run build          # compiles src/ to lib/
```

- [`example/`](example) is an Expo app that runs the library from `src/` with a small backend on Grow's sandbox. See [its README](example/README.md).
- [`lab/`](lab) is a browser page for trying the UI-free client next to Grow's own web SDK: `node lab/server.mjs`.
- [`website/`](website) is the documentation site: `cd website && npm install && npm run dev`.
- `npm pack` builds and packs exactly what gets published.

<details>
<summary><b>Releasing</b></summary>

Work happens on `develop`; `main` is for releases. GitHub Actions runs CI ([`ci.yml`](.github/workflows/ci.yml)) on every push to either branch and on pull requests: library typecheck, tests and a dry-run pack, plus the example's typecheck and lint.

Releases are automatic ([`publish.yml`](.github/workflows/publish.yml)). Merging `develop` into `main` releases what [CHANGELOG.md](CHANGELOG.md) lists under **Unreleased**:

1. CI runs again.
2. [`scripts/release.mjs`](scripts/release.mjs) picks the version from the headings with entries: only **Fixed** or **Security** → patch; **Added**, **Changed** or **Deprecated** → minor; **Removed** or a line marked **BREAKING** → major (minor before 1.0.0).
3. The bump and the dated changelog are committed to `main` as `Release vX.Y.Z` and tagged.
4. npm ([trusted publishing](https://docs.npmjs.com/trusted-publishers): no npm token in GitHub, each release with a provenance statement), GitHub Packages, the GitHub Release and the docs site follow.
5. `main` is merged back into `develop`.

The site is deployed only after npm has the version, and shows the version from `package.json`. A daily check ([`version-sync.yml`](.github/workflows/version-sync.yml)) compares the site's `version.json`, `main` and npm: it redeploys the site if it is behind, and fails (GitHub emails the maintainers) if a release didn't reach npm.

An empty **Unreleased** releases nothing, so docs and chores can go to `main` without a new version. Try the plan locally with `node scripts/release.mjs --dry-run`.

</details>

## License

[MIT](LICENSE) © OrcanixR-D
