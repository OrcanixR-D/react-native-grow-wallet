# Grow wallet: Expo demo (native modal, no Grow web SDK)

A native bottom-sheet payment modal for Grow (Meshulam). It does what Grow's web wallet SDK does, by calling the same client endpoints from `src/grow/grow-headless.js`.

Methods covered: **credit card, Bit, bank transfer, PayBox**, and **Google Pay** on Android (needs a development build, see below). Apple Pay is left out.

## Run

```bash
npm install
npm run server          # backend on :5180 (sandbox = Grow docs' sandbox IDs)
npx expo start --ios    # or: npx expo start --web
```

Note for a real phone: set `EXPO_PUBLIC_API_URL=http://<your-mac-LAN-ip>:5180`.

### Android with Google Pay (development build)

Google Pay uses a native module (`modules/grow-google-pay`), so it does not run in Expo Go. With the phone connected over USB (USB debugging on):

```bash
npm run server
EXPO_PUBLIC_API_URL=http://<your-mac-LAN-ip>:5180 npx expo run:android --device
```

In Expo Go, on iOS and on the web the Google Pay button is simply not shown.

## Sandbox / production flag

| Where | Flag | Effect |
|---|---|---|
| App | `EXPO_PUBLIC_GROW_ENV=sandbox\|production` (default `sandbox`) | Grow client env `SANDBOX` / `PRODUCTION`. Development builds also show a toggle. |
| Server | `GROW_ENV=sandbox\|production` | Default env when the app sends none |
| Server | `GROW_ALLOWED_ENVS=production` | Which envs the app may ask for. **Set this to `production` only in production.** |
| Server | `GROW_SANDBOX_*`, `GROW_PRODUCTION_*` (`SERVER`, `USER_ID`, `PAGE_CODE`) | Host and credentials per env |

Hosts:

| | Sandbox | Production |
|---|---|---|
| Server API (`createPaymentProcess`) | `https://sandbox.meshulam.co.il/api/light/server/1.0` | `https://secure.meshulam.co.il/api/light/server/1.0` |
| Wallet API (the sheet) | `https://sandbox.meshulam.co.il/api/light/web/1.0` | `https://secure.meshulam.co.il/api/light/web/1.0` |

Override the wallet API with the provider's `apiBaseUrl`. PayBox hosts come from Grow's SDK config. Sandbox falls back to the example IDs published in Grow's docs; production needs your own IDs.

```bash
GROW_PRODUCTION_USER_ID=... GROW_PRODUCTION_PAGE_CODE=... npm run server
EXPO_PUBLIC_GROW_ENV=production npx expo start --ios
```

## Using it in your app

```tsx
<GrowWalletProvider environment="SANDBOX" cardParentOrigin="https://localhost" events={{ onSuccess, onFailure }}>
  <App />
</GrowWalletProvider>

const { renderPaymentOptions } = useGrowWallet();
renderPaymentOptions(authCode); // authCode from your server's createPaymentProcess
```

Events follow Grow's web SDK:

- `onSuccess({ status: 1, data })`, where `data` is `{ payment_sum, full_name, payment_method, number_of_payments, confirmation_number, masav_reference }` (`masav_reference` for bank transfer only).
- `onFailure({ status: 0, message })` only when the wallet cannot open (`drawWalletPageData` failed). Any failure after that is `onError`. Messages are Grow's own: `err.message`, then `data.message`, then its Hebrew fallback.
- `onTimeout` when the session's time runs out, but only while no payment is under way. A Bit, PayBox, bank or card payment in progress keeps going and can still succeed; if it is cancelled after the time ran out, the timeout fires then.
- During a Bit, PayBox or bank-transfer payment, the X, a backdrop tap, Android back and the "ביטול ובחירת אמצעי תשלום אחר" link open Grow's "ביטול עסקה" confirm screen, as the SDK does. "לא, התחרטתי" returns to the payment; "בטל את העסקה" cancels it at Grow (`onPaymentCancel`) and goes back to the payment methods. If the time runs out on that screen, the payment is cancelled and the timeout fires.
- A programmatic `close()` during such a payment cancels it first without asking. If Grow refuses because the payment already went through, the sheet stays open with Grow's message and `onSuccess` still follows.

## How each method works

| Method | In the app |
|---|---|
| Bit | Opens the Bit app link, polls status, and the modal updates itself. With the provider's `returnUrl` (the demo passes `Linking.createURL('grow-return')`), the link's `return_scheme` is pointed at the app, so after approving, Bit reopens the app instead of Grow's web finish page; the app finalizes the payment itself (`setBitPayment`). |
| PayBox | Opens the PayBox app link, polls status |
| Bank transfer | Bank + branch pickers (Grow's lists), account number and owner, `bankAccountValidation`, then a payment request the customer approves in the bank app; polls status |
| Credit card | Grow's hosted card form in a WebView inside the modal. Grow has no card API, so card digits never touch the app. |
| Google Pay (Android) | As Grow's web SDK: `doPayment` (type 14), Google's native sheet with the request built from the draw's `googlePayData` (gateway, card networks, merchant), then `chargePaymentToken` with `token_type: GooglePay`. Shown only when Google's `isReadyToPay` says yes. Closing the sheet returns to the methods. |

Polling pauses when the app goes to the background and resumes when it comes back (`AppState`).

## Looks and text (follows Grow's web SDK)

- **Hebrew, right to left.** Text comes from `drawWalletPageData.translationsArr`, Grow's own strings. A key missing from the response falls back to the Hebrew defaults in `HE` (in `GrowWallet.tsx`), and an unknown key shows the key itself, so missing text never breaks the sheet.
- **Buttons** use the layout and colours of Grow's `w.css`, with the logos (Visa/Mastercard, bit, PayBox) read at runtime from Grow's own template `html/w.html` (`getButtonLogos()`). If that fails, the buttons show text labels.
- **Payment methods** come from the page itself (`transaction_typesArr` in the draw response). The demo server sends no `transactionTypes`, so the page's own settings decide; pass `transactionTypes` to narrow them. Apple Pay is filtered out; Google Pay shows only on Android builds that include the native module. If credit card is the only method and there is nothing to choose, the sheet opens the card form directly, as Grow's SDK does.
- **Installments (תשלומים).** When the page lets the customer choose, a "תשלומים" row with a dropdown ("בחירת כמות תשלומים") appears above the methods, filled from `paymentNumArr`. Send a fixed `paymentNum` in `createPaymentProcess` and the row shows that number as plain text, without the dropdown; a fixed 1 hides the row. The chosen number goes to `doPayment` as `payment_num`, with `type_id` 4 (payments) or 2 (one payment). Bit and bank transfer allow one payment only: they are sent as 1 and show Grow's notice. Try it with the demo's "Fixed payments" field.
- **Main buttons** ("לתשלום…", "המשך") use Grow's `.Gr0W8-confirm-btn` colours: navy `#050533`, white 18px text, radius 6.
- **Customer fields** (name, phone, email, …) are shown only when `display_fields` in the response asks for them for the chosen method, as in Grow's SDK. Otherwise the values from `createPaymentProcess` are used as is. Leave `fullName` / `phone` out of `createPaymentProcess` and Grow asks for them: the sheet then shows a required name and phone step, validated with Grow's rules.
- **Sheet**: one fixed height (65% of the screen, `SHEET_SHARE`) on every screen. The backdrop fades in, the sheet slides up, and the card form fades in over a spinner once it has loaded.
- **Installments** show only when the page allows it (`show_payments_select`) and card is offered.

## Caveats

- `grow-headless.js` uses Grow's **undocumented** client endpoints (`/api/light/web/1.0`). Grow can change them in any SDK release, so get Grow's OK before shipping.
- Fulfil orders from your server's `notifyUrl` webhook plus `approveTransaction` (`GROW_NOTIFY_URL`), not from the in-app `onSuccess`.
- Bank transfer and PayBox run against the sandbox (start, status polling, cancel). A sandbox bank transfer to a made-up account is rejected by the bank (`payment_status 2`). The account still has to pass the bank checksum first (for example bank 12, branch 60, account 100001). A real approval needs a real test account from Grow.
- Requests to Grow are sent without cookies (`credentials: 'omit'`), as a browser does for Grow's web SDK. With React Native's default (cookies on), Grow began answering error 714 (access blocked) after a few sessions.
- PayBox cancel sends only `l`. With the full request body Grow refuses it ("payment type does not match number of payments").
- PayBox on mobile: the wallet opens the PayBox transaction up front (`StartPayBoxProcess`) and, like Grow's SDK, hides PayBox when Grow refuses it. Grow's sandbox currently refuses it with error 1685 (PayBox identification failed), so PayBox does not show.
- Bit return to the app: tested on iPhone in Expo Go against Grow's sandbox, which uses the real Bit app; Bit opened the app. Not documented by Grow or Bit, so ask Grow to confirm it stays supported. The return URL carries the Bit payment id (`?grow_bit=<id>`). If the OS closed the app while the customer was in Bit, the reopened app reads that id and finishes the payment the way Grow's finish page does (`setBitPayment?bit_payment_id=<id>&zone=return`), then shows the result and fires `onSuccess` / `onError`. Still fulfil orders from the `notifyUrl` webhook. In development, a JS reload replays the launch URL, so the same id may be finished twice (an error screen); a real launch does not.
- The card success message (`postMessage`, forwarded from the WebView) has not been tested with a real card yet.
- Google Pay environment: Grow's draw says `PRODUCTION` even on its sandbox. With `environment="SANDBOX"` the modal uses Google's `TEST` environment (Google's test cards, no real card); override with the provider's `googlePayEnvironment` prop. Google's `PRODUCTION` environment in a native app needs the app (package name + signing key) approved in the Google Pay & Wallet Console for Grow's merchant ID, which only Grow can arrange. The web SDK's `authJwt` / `merchantOrigin` are web-only and are not sent.
