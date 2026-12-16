# Getting started

## Requirements

- React Native 0.7x or newer, or Expo SDK 5x or newer
- [`react-native-svg`](https://github.com/software-mansion/react-native-svg) 12 or newer
- [`react-native-webview`](https://github.com/react-native-webview/react-native-webview) 11 or newer
- A Grow account with a payment page, and a server of your own to create payments

## Installation

::: code-group

```bash [npm]
npm install react-native-grow-wallet react-native-svg react-native-webview
```

```bash [yarn]
yarn add react-native-grow-wallet react-native-svg react-native-webview
```

```bash [Expo]
npx expo install react-native-grow-wallet react-native-svg react-native-webview
```

:::

In an Expo app, `npx expo install` picks the peer versions that match your SDK. In a plain React Native app, install the iOS pods afterwards:

```bash
cd ios && pod install
```

## Add the provider

Wrap your app once with `GrowWalletProvider`. It renders the sheet above everything else when it's open.

```tsx
import { GrowWalletProvider } from "react-native-grow-wallet";

export default function App() {
  return (
    <GrowWalletProvider
      environment="SANDBOX"
      cardParentOrigin="https://localhost"
      events={{
        onSuccess: (r) => console.log("paid", r.data.confirmation_number),
        onError: (r) => console.log("error", r.message),
      }}
    >
      <RootNavigator />
    </GrowWalletProvider>
  );
}
```

`environment` must match the Grow environment your server creates payments in. Start with `SANDBOX`.

## Open the sheet

Ask your server for an `authCode`, then pass it to `renderPaymentOptions`:

```tsx
import { Button } from "react-native";
import { useGrowWallet } from "react-native-grow-wallet";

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

The customer picks a method and pays inside the sheet. `onSuccess` fires when the payment goes through.

::: tip Fulfil orders on the server
`onSuccess` is for your UI. Ship the order from Grow's `notifyUrl` webhook on your server, which is the source of truth. See [Your server](./server).
:::

## Next steps

- [Your server](./server): create payments and handle Grow's webhook.
- [Bit returning to your app](./bit-return): one prop and a URL scheme.
- [API reference](/api/provider): every prop and event.

## Try the example app

The repository has an Expo app with a small backend that runs against Grow's sandbox:

```bash
git clone https://github.com/OrcanixR-D/react-native-grow-wallet
cd react-native-grow-wallet && npm install
cd example && npm install
npm run server   # in one terminal
npm start        # in another, then scan the QR code with Expo Go
```

See the [example README](https://github.com/OrcanixR-D/react-native-grow-wallet/tree/main/example) for details.
