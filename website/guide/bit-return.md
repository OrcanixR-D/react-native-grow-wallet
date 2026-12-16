# Bit returning to your app

Without a return URL, Bit sends the customer to Grow's web page after they approve. With one, Bit opens your app again and the sheet finishes the payment itself.

That works even if the system closed your app while the customer was in Bit: when the app starts from the return URL, the provider picks up the payment and completes it.

## 1. Give your app a URL scheme

::: code-group

```json [Expo (app.json)]
{
  "expo": {
    "scheme": "myapp"
  }
}
```

```xml [iOS (Info.plist)]
<key>CFBundleURLTypes</key>
<array>
  <dict>
    <key>CFBundleURLSchemes</key>
    <array>
      <string>myapp</string>
    </array>
  </dict>
</array>
```

```xml [Android (AndroidManifest.xml)]
<intent-filter>
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data android:scheme="myapp" />
</intent-filter>
```

:::

## 2. Pass `returnUrl`

::: code-group

```tsx [Expo]
import * as Linking from "expo-linking";

<GrowWalletProvider
  environment="SANDBOX"
  cardParentOrigin="https://localhost"
  returnUrl={Linking.createURL("grow-return")}
>
```

```tsx [Plain React Native]
<GrowWalletProvider
  environment="SANDBOX"
  cardParentOrigin="https://localhost"
  returnUrl="myapp://grow-return"
>
```

:::

In Expo, `Linking.createURL` gives `exp://…` in Expo Go and `myapp://grow-return` in builds, so the same code works in both.

## 3. Keep your router out of the way

If your app uses a router (Expo Router, React Navigation linking), make it ignore the `grow-return` path, or add an empty screen for it. Otherwise the router may show a "not found" screen when Bit reopens the app.

## How it works

The sheet adds a `grow_bit=<payment id>` parameter to your return URL and hands it to Grow as Bit's return target. When the app opens with that URL, the provider reads the id (`bitPaymentIdFromUrl`) and finishes the payment at Grow. If you build your own UI, the [client](/api/client) exposes the same two pieces: `bitPaymentIdFromUrl(url)` and `wallet.finishBitReturn(id)`.

::: info Tested, not documented
This was tested with the real Bit app against Grow's sandbox. Neither Grow nor Bit documents the return flow, so confirm it with Grow before relying on it.
:::
