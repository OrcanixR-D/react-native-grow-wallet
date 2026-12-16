# What is Grow Wallet for React Native?

`react-native-grow-wallet` is a native payment sheet for [Grow](https://grow.business) (Meshulam) wallet payments in React Native and Expo apps. It gives your app the same checkout Grow's web wallet SDK gives a website, built from native views instead of a web page.

<img class="screenshot" src="/images/phone.png" alt="The payment sheet on iPhone" width="320">

## Why a native sheet?

Grow's wallet SDK is a browser script. Running it in an app means a WebView around the whole checkout, with web scrolling, web fonts and no access to the native apps the customer pays with. This package talks to the same wallet endpoints the web SDK uses and draws the checkout itself:

- **Feels like the rest of your app.** Native views, native gestures, a bottom sheet that slides up over your screen.
- **Payment apps open directly.** Bit and PayBox open their apps from a deep link, and Bit can hand the customer straight back to you.
- **Card data stays out of your app.** The card form is Grow's own hosted page in a WebView inside the sheet. Card digits go from that page to Grow.
- **Same events as the web SDK.** If your web checkout already listens to Grow's events, the app code reads the same way.

## What's included

| | |
|---|---|
| `GrowWalletProvider` + `useGrowWallet()` | The sheet. Wrap your app once, then open it with an `authCode` from your server. |
| `createGrowWallet()` | The UI-free client the sheet runs on, for building your own interface. |
| Google Pay module | Optional native Android module, linked automatically in Expo builds. |

## How a payment flows

1. **The app** asks your server to start a checkout.
2. **Your server** calls Grow's `createPaymentProcess` with your `userId` and `pageCode`, and returns the `authCode` Grow gives back.
3. **The app** opens the sheet with that `authCode`. The customer picks a method and pays, talking to Grow directly.
4. **Grow** calls your server's `notifyUrl` webhook. Your server verifies it, fulfils the order and calls `approveTransaction`.

Your Grow credentials never reach the app: the server creates the payment and the app only gets a one-time `authCode`.

## Status

The package is young (0.x). It has been tested against Grow's sandbox on iPhone, iPad and Android, including the real Bit app. See [going to production](./production) for what is still unverified.

::: warning Unofficial
This project is not made, endorsed or supported by Grow / Meshulam. It calls the same client endpoints Grow's web wallet SDK calls, which Grow does not document and may change at any time. Confirm with Grow before using it in production.
:::
