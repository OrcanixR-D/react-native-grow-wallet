# react-native-grow-wallet

A native payment sheet for React Native and Expo apps, for [Grow](https://grow.business) (Meshulam) wallet payments: credit card, Bit, PayBox, bank transfer and Google Pay, in Hebrew and RTL, with no WebView except Grow's own hosted card form.

> **Status:** tested in Expo (Expo Go on iPhone, a development build on Android). Packaging for npm and plain React Native support are in progress.

> **Unofficial.** This project is not made, endorsed or supported by Grow / Meshulam. It calls the same client endpoints Grow's web wallet SDK calls, which Grow does not document and may change at any time. Confirm with Grow before using it in production.

## What's here

| Path | What it is |
|---|---|
| [`grow-expo-demo/`](grow-expo-demo) | The Expo app: the payment sheet (`src/grow/GrowWallet.tsx`), the headless client (`src/grow/grow-headless.js`), a local Google Pay module and a small backend. Start here: [its README](grow-expo-demo/README.md). |
| [`GROW-PROTOCOL.md`](GROW-PROTOCOL.md) | Notes on what Grow's web wallet SDK does on the wire. |
| `grow-headless.js`, `index.html`, `server.mjs` | A browser lab for the headless client (`node server.mjs`). |

## Quick start

```bash
cd grow-expo-demo
npm install
npm run server   # backend on :5180, Grow's sandbox by default
npx expo start   # scan the QR with Expo Go
```

Test on Grow's sandbox. Don't run real payments while developing.

## License

[MIT](LICENSE)
