# GrowWalletProvider

Renders the payment sheet and gives its subtree [`useGrowWallet()`](#usegrowwallet). Put it once near the root of your app.

```tsx
import { GrowWalletProvider } from "react-native-grow-wallet";

<GrowWalletProvider
  environment="SANDBOX"
  cardParentOrigin="https://localhost"
  returnUrl="myapp://grow-return"
  events={{ onSuccess, onError }}
>
  {children}
</GrowWalletProvider>
```

## Props

| Prop | Type | Required | Description |
|---|---|:---:|---|
| `environment` | `"SANDBOX" \| "PRODUCTION"` | ✅ | Must match the Grow environment your server created the payment in. |
| `cardParentOrigin` | `string` | ✅ | Origin the card form runs under. The card WebView loads with it as its base URL, and it is sent to Grow as `parent_domain`. `"https://localhost"` works for testing. |
| `returnUrl` | `string` | | Your app's own URL. After the customer approves in Bit, Bit opens it instead of Grow's web finish page. See [Bit returning to your app](/guide/bit-return). |
| `events` | [`GrowEvents`](./events) | | Payment callbacks. |
| `googlePayEnvironment` | `"TEST" \| "PRODUCTION"` | | Environment for Google's sheet. Default: `TEST` on `SANDBOX`, Grow's value on `PRODUCTION`. |
| `apiBaseUrl` | `string` | | Grow wallet API base URL. Default: `https://sandbox.meshulam.co.il/api/light/web/1.0` (sandbox) or `https://secure.meshulam.co.il/api/light/web/1.0` (production). |
| `log` | `(message: string, data?: unknown) => void` | | Logs requests and events, for debugging. |
| `children` | `ReactNode` | | Your app. |

## useGrowWallet()

```tsx
const { renderPaymentOptions, close } = useGrowWallet();
```

| Returns | Type | Description |
|---|---|---|
| `renderPaymentOptions` | `(authCode: string) => Promise<void>` | Opens the sheet for a payment your server created. |
| `close` | `() => void` | Closes the sheet. During a Bit, PayBox or bank-transfer payment it cancels the payment at Grow first. |

Call it inside `GrowWalletProvider`.

## Other exports

| Export | Description |
|---|---|
| `createGrowWallet` | The [UI-free client](./client). |
| `bitPaymentIdFromUrl(url)` | The Bit payment id on a URL Bit reopened the app with, or `null`. |
| `hasGooglePay()` | `true` when the Google Pay native module is available. |
| `PaymentType` | Grow's payment type ids: `CREDIT` 1, `PAYBOX` 5, `BIT` 6, `GOOGLE_PAY` 14, `BANK_TRANSFER` 15. |
| `ChargeType` | `DIRECT_DEBIT` 1, `ONE_PAYMENT` 2, `PAYMENTS` 4. |
| `PaymentMethodName` | Display names by payment type id. |

All types are exported too: `GrowEvents`, `GrowSuccess`, `GrowFailure`, `GrowPaymentEvent`, `GrowWallet`, `GrowWalletInfo`, `GrowSdkEnvironment`, `GrowWalletProviderProps` and more.
