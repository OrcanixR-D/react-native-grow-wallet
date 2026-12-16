# UI-free client

`createGrowWallet()` is the client the sheet runs on. Use it to draw your own checkout on the same protocol. It is plain JavaScript with no React or React Native dependency.

```ts
import { createGrowWallet, PaymentType } from "react-native-grow-wallet";
import { Linking } from "react-native";

const wallet = createGrowWallet({
  environment: "SANDBOX",
  platform: "iphone",
  events: { onSuccess, onError },
});

const info = await wallet.open(authCode); // sum, methods, banks, fields...

if (info.methods.includes(PaymentType.BIT)) {
  const { link } = await wallet.payBit();
  if (link) await Linking.openURL(link);
}
```

## Options

| Option | Type | Description |
|---|---|---|
| `environment` | `"SANDBOX" \| "PRODUCTION"` | Grow environment. Default `SANDBOX`. |
| `platform` | `"web" \| "iphone" \| "android"` | On phones, Bit and PayBox return app links instead of QR codes. |
| `origin` | `string` | Origin sent to Grow when opening the wallet. |
| `events` | [`GrowEvents`](./events) | Same callbacks as the provider. |
| `returnUrl` | `string` | Your app's URL for Bit to return to. |
| `apiBaseUrl` | `string` | Grow wallet API base URL override. |
| `googlePay` | `boolean` | List Google Pay when Grow offers it. |
| `log` | `(msg, data?) => void` | Debug logging. |

## Methods

| Method | Description |
|---|---|
| `open(authCode, opts?)` | Opens the payment. Resolves with `GrowWalletInfo`: sum, methods, customer, banks, installments, Grow's texts, time left. `opts.onPageData(info)` runs as soon as Grow's page data is in, alongside the PayBox start (for example Google's `isReadyToPay`); `open()` waits for it. |
| `preload()` | Fetches Grow's runtime files and button art ahead of the first payment, so `open()` goes straight to the page data. Shared by all wallets of the same environment. Never throws; resolves with the button art. |
| `close()` | Stops timers and polling. |
| `describe()` | The last `GrowWalletInfo`, or `null`. |
| `setFields(fields)` | Sets customer fields (`full_name`, `phone`, …) before paying. |
| `displayFieldsFor(type)` | Customer fields Grow asks for before paying with this method. |
| `payCredit({ parentDomain })` | Starts a card payment. Resolves with the hosted form `url` to load in a WebView. |
| `handleCreditMessage(msg)` | Pass the card WebView's messages here. Returns `true` when handled. |
| `payBit()` | Starts Bit. Resolves with `{ link }` on phones or `{ qr }` on web. |
| `finishBitReturn(bitPaymentId)` | Finishes a Bit payment after the app was reopened from the return URL. `true` = paid. |
| `payPayBox()` | Starts PayBox. Resolves with `{ link }` or `{ qr }`. |
| `payBankTransfer(fields)` | Starts a bank transfer with `bank_code`, `branch_code`, `bank_account`, `account_owner_name`. |
| `getBankBranches(bankCode)` | Branches for a bank. |
| `validateBankAccount(fields)` | Grow's account validation. |
| `googlePayConfig()` | Grow's Google Pay settings for Google's `isReadyToPay`. |
| `startGooglePay()` | Opens the payment at Grow and returns the `PaymentDataRequest` for Google's sheet. |
| `completeGooglePay(paymentData)` | Charges Google's payment data at Grow. `true` = paid. |
| `abortGooglePay(error?)` | The customer closed Google's sheet, or it failed. |
| `getButtonLogos()` | Grow's own payment-button art (SVG markup). |
| `cancel()` | Cancels the running Bit, PayBox or bank payment at Grow. |
| `pause()` / `resume()` | Pause polling, for example while the app is in the background. |

## Properties

| Property | Description |
|---|---|
| `secondsLeft` | Session time left. |
| `paying` | `true` while a Bit, PayBox or bank-transfer payment waits for the customer. |
| `activeBitId` | The Bit payment this wallet is running, or `null`. |
| `cancelMessage` | Grow's reason for the last refused cancel (`""` if none). |

Full types: [`src/grow-headless.d.ts`](https://github.com/OrcanixR-D/react-native-grow-wallet/blob/main/src/grow-headless.d.ts). The wire protocol is described in [Grow wallet protocol](/reference/protocol).
