---
layout: page
title: Grow payments for React Native and Expo
sidebar: false
aside: false
---

<script setup>
import { useData } from "vitepress";
// The version comes from package.json, through themeConfig (config.mts).
const { theme } = useData();
</script>

<div class="home">

<section class="hero">
  <div class="hero-text">
    <p class="eyebrow">React Native · Expo · v{{ theme.version }}</p>
    <h1>Grow payments,<br>native in your app.</h1>
    <p class="hero-lead">A payment sheet for Grow (Meshulam) built from React Native views. Credit card, Bit, PayBox, bank transfer and Google Pay, in Hebrew, with the same events as Grow's web SDK.</p>
    <div class="install vp-doc">

```bash
npm install react-native-grow-wallet
```

</div>
    <div class="hero-links">
      <a class="btn primary" href="./guide/getting-started">Get started</a>
      <a class="btn" href="./guide/introduction">Why native</a>
      <a class="btn text" href="https://github.com/OrcanixR-D/react-native-grow-wallet">GitHub →</a>
    </div>
  </div>
  <figure class="hero-shot">
    <img src="/images/phone.png" alt="The payment sheet on iPhone: Bit, credit card, PayBox and bank transfer" width="320" height="451">
  </figure>
</section>

<ul class="methods" aria-label="Supported payment methods">
  <li>Credit card</li>
  <li>Bit</li>
  <li>PayBox</li>
  <li>Bank transfer</li>
  <li>Google Pay <span>Android</span></li>
</ul>

<section class="grid-section">
  <h2>What you get</h2>
  <div class="grid">
    <div class="cell">
      <span class="idx">01</span>
      <h3>Native views, hosted card form</h3>
      <p>The sheet is React Native. The only WebView is Grow's own card form, so card numbers never pass through your code.</p>
    </div>
    <div class="cell">
      <span class="idx">02</span>
      <h3>Every wallet method</h3>
      <p>Card with installments, Bit, PayBox, bank transfer, and Google Pay on Android. Your Grow page decides which ones appear.</p>
    </div>
    <div class="cell">
      <span class="idx">03</span>
      <h3>Bit returns to your app</h3>
      <p>Give it a return URL and the sheet finishes the payment when Bit sends the customer back, even if the system closed your app.</p>
    </div>
    <div class="cell">
      <span class="idx">04</span>
      <h3>The web SDK's events</h3>
      <p><code>onSuccess</code>, <code>onFailure</code>, <code>onError</code>, <code>onTimeout</code> and the rest, with the same shapes and Grow's own messages.</p>
    </div>
    <div class="cell">
      <span class="idx">05</span>
      <h3>Hebrew, right to left</h3>
      <p>Grow's texts, button art and button order. Two methods per row; an odd one out takes the whole row.</p>
    </div>
    <div class="cell">
      <span class="idx">06</span>
      <h3>Expo or bare React Native</h3>
      <p>Runs in Expo Go, development builds and plain React Native. Google Pay is an optional native module.</p>
    </div>
  </div>
</section>

<section class="split">
  <div class="split-text">
    <h2>Three moving parts</h2>
    <ol class="parts">
      <li><strong>Your server</strong> calls Grow's <code>createPaymentProcess</code> and returns the <code>authCode</code>.</li>
      <li><strong>Your app</strong> passes it to <code>renderPaymentOptions</code>. The sheet opens.</li>
      <li><strong>Grow's webhook</strong> tells your server the payment went through. Fulfil the order there.</li>
    </ol>
    <a class="more" href="./guide/server">Set up the server →</a>
  </div>
  <div class="split-code vp-doc">

```tsx
import { GrowWalletProvider, useGrowWallet } from "react-native-grow-wallet";

export default function App() {
  return (
    <GrowWalletProvider
      environment="SANDBOX"
      cardParentOrigin="https://localhost"
      returnUrl="myapp://grow-return"
      events={{ onSuccess: onPaid }}
    >
      <Checkout />
    </GrowWalletProvider>
  );
}

function Checkout() {
  const { renderPaymentOptions } = useGrowWallet();
  const pay = async () => {
    const { authCode } = await createPayment(); // your server
    await renderPaymentOptions(authCode);
  };
  return <Button title="Pay" onPress={pay} />;
}
```

  </div>
</section>

<section class="tablet">
  <h2>On tablets</h2>
  <p>The same sheet on iPad and Android tablets, two methods per row.</p>
  <img src="/images/tablet.png" alt="The payment sheet on iPad, two payment methods per row" width="1000" height="438" loading="lazy">
</section>

<aside class="note">
  <strong>Unofficial.</strong> Not made, endorsed or supported by Grow / Meshulam. It calls the client endpoints Grow's web wallet SDK calls, which Grow does not document and may change. Check with Grow before going to production.
</aside>

</div>
