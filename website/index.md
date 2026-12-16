---
layout: home
title: Native Grow payments for React Native and Expo

hero:
  name: Grow Wallet
  text: Native payments for React Native and Expo
  tagline: Credit card, Bit, PayBox, bank transfer and Google Pay in one native sheet. Hebrew, right to left, with the same events as Grow's web SDK.
  image:
    src: /images/phone.png
    alt: The payment sheet on iPhone
  actions:
    - theme: brand
      text: Get started
      link: /guide/getting-started
    - theme: alt
      text: Why native?
      link: /guide/introduction
    - theme: alt
      text: View on GitHub
      link: https://github.com/OrcanixR-D/react-native-grow-wallet

features:
  - icon: 📱
    title: Native, not a web page
    details: Built from React Native views. The only WebView is Grow's own hosted card form, so card digits never touch your app.
  - icon: 💳
    title: Every Grow wallet method
    details: Credit card with installments, Bit, PayBox, bank transfer, and Google Pay on Android. The Grow page decides which ones show.
  - icon: ↩️
    title: Bit comes back to your app
    details: With a return URL, the sheet finishes the payment when Bit hands the customer back, even if the system closed your app meanwhile.
  - icon: 🔔
    title: Same events as the web SDK
    details: onSuccess, onFailure, onError, onTimeout and the rest, with the same shapes and Grow's own messages.
  - icon: 🌍
    title: Hebrew and right to left
    details: Grow's own texts and button art. Phones get a list; tablets get a two-column grid.
  - icon: 🧩
    title: Expo and plain React Native
    details: Works in Expo Go, development builds and plain React Native. Google Pay is an optional native module.
---

<div class="home-section">

## Up and running in three steps

<p class="lead">Your server creates the payment, your app shows the sheet, your server confirms the order.</p>

<div class="steps">
  <div class="step">
    <div class="num">1</div>
    <h3>Install</h3>
    <p>Add the package and its two peers, <code>react-native-svg</code> and <code>react-native-webview</code>, with npm, yarn or <code>npx expo install</code>.</p>
  </div>
  <div class="step">
    <div class="num">2</div>
    <h3>Create the payment on your server</h3>
    <p>Call Grow's <code>createPaymentProcess</code> with your credentials and send the returned <code>authCode</code> to the app.</p>
  </div>
  <div class="step">
    <div class="num">3</div>
    <h3>Open the sheet</h3>
    <p>Wrap your app in <code>GrowWalletProvider</code> and call <code>renderPaymentOptions(authCode)</code>. Fulfil the order from Grow's webhook.</p>
  </div>
</div>

## A few lines of code

```tsx
import { GrowWalletProvider, useGrowWallet } from "react-native-grow-wallet";

export default function App() {
  return (
    <GrowWalletProvider
      environment="SANDBOX"
      cardParentOrigin="https://localhost"
      returnUrl="myapp://grow-return"
      events={{ onSuccess: (r) => console.log("paid", r.data.confirmation_number) }}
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

## Made for tablets too

<p class="lead">On iPad and Android tablets, the payment methods sit in a two-column grid.</p>

<img class="screenshot" src="/images/tablet.png" alt="The payment sheet on iPad with the payment methods in a two-column grid" width="760">

<div class="disclaimer">

**Unofficial.** This project is not made, endorsed or supported by Grow / Meshulam. It calls the same client endpoints Grow's web wallet SDK calls, which Grow does not document and may change at any time. Confirm with Grow before using it in production.

</div>

</div>
