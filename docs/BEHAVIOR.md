# How the sheet behaves

Details of what the sheet does, matched against Grow's web SDK. For setup see the [README](https://github.com/OrcanixR-D/react-native-grow-wallet#readme).

## Events in detail

Events follow Grow's web SDK:

- `onSuccess({ status: 1, data })`, where `data` is `{ payment_sum, full_name, payment_method, number_of_payments, confirmation_number, masav_reference }` (`masav_reference` for bank transfer only).
- `onFailure({ status: 0, message })` only when the wallet cannot open (`drawWalletPageData` failed). Any failure after that is `onError`. Messages are Grow's own: `err.message`, then `data.message`, then its Hebrew fallback.
- `onTimeout` when the session's time runs out, but only while no payment is under way. A Bit, PayBox, bank or card payment in progress keeps going and can still succeed; if it is cancelled after the time ran out, the timeout fires then.
- During a Bit, PayBox or bank-transfer payment, the X, a backdrop tap, Android back and the "ביטול ובחירת אמצעי תשלום אחר" link open Grow's "ביטול עסקה" confirm screen, as the SDK does. "לא, התחרטתי" returns to the payment; "בטל את העסקה" cancels it at Grow (`onPaymentCancel`) and goes back to the payment methods. If the time runs out on that screen, the payment is cancelled and the timeout fires.
- A programmatic `close()` during such a payment cancels it first without asking. If Grow refuses because the payment already went through, the sheet stays open with Grow's message and `onSuccess` still follows.

## How each method works

| Method | In the app |
|---|---|
| Bit | Opens the Bit app link, polls status, and the modal updates itself. With the provider's `returnUrl` (the example passes `Linking.createURL('grow-return')`), the link's `return_scheme` is pointed at the app, so after approving, Bit reopens the app instead of Grow's web finish page; the app finalizes the payment itself (`setBitPayment`). |
| PayBox | Opens the PayBox app link, polls status |
| Bank transfer | Bank + branch pickers (Grow's lists), account number and owner, `bankAccountValidation`, then a payment request the customer approves in the bank app; polls status |
| Credit card | Grow's hosted card form in a WebView inside the modal. Grow has no card API, so card digits never touch the app. |
| Google Pay (Android) | As Grow's web SDK: `doPayment` (type 14), Google's native sheet with the request built from the draw's `googlePayData` (gateway, card networks, merchant), then `chargePaymentToken` with `token_type: GooglePay`. Shown only when Google's `isReadyToPay` says yes. Closing the sheet returns to the methods. |

Polling pauses when the app goes to the background and resumes when it comes back (`AppState`).

## Looks and text (follows Grow's web SDK)

- **Hebrew, right to left.** Text comes from `drawWalletPageData.translationsArr`, Grow's own strings. A key missing from the response falls back to the Hebrew defaults in `HE` (in `src/GrowWallet.tsx`), and an unknown key shows the key itself, so missing text never breaks the sheet.
- **Buttons** use the layout and colours of Grow's `w.css`, with the logos (Visa/Mastercard, bit, PayBox) read at runtime from Grow's own template `html/w.html` (`getButtonLogos()`). If that fails, the buttons show text labels.
- **Payment methods** come from the page itself (`transaction_typesArr` in the draw response). The example server sends no `transactionTypes`, so the page's own settings decide; pass `transactionTypes` to narrow them. Apple Pay is filtered out; Google Pay shows only on Android builds that include the native module. If credit card is the only method and there is nothing to choose, the sheet opens the card form directly, as Grow's SDK does.
- **Installments (תשלומים).** When the page lets the customer choose, a "תשלומים" row with a dropdown ("בחירת כמות תשלומים") appears above the methods, filled from `paymentNumArr`. Send a fixed `paymentNum` in `createPaymentProcess` and the row shows that number as plain text, without the dropdown; a fixed 1 hides the row. The chosen number goes to `doPayment` as `payment_num`, with `type_id` 4 (payments) or 2 (one payment). Bit and bank transfer allow one payment only: they are sent as 1 and show Grow's notice. Try it with the example app's "Fixed payments" field.
- **Main buttons** ("לתשלום…", "המשך") use Grow's `.Gr0W8-confirm-btn` colours: navy `#050533`, white 18px text, radius 6.
- **Customer fields** (name, phone, email, …) are shown only when `display_fields` in the response asks for them for the chosen method, as in Grow's SDK. Otherwise the values from `createPaymentProcess` are used as is. Leave `fullName` / `phone` out of `createPaymentProcess` and Grow asks for them: the sheet then shows a required name and phone step, validated with Grow's rules.
- **Sheet**: one fixed height (65% of the screen, `SHEET_SHARE`) on every screen. The backdrop fades in, the sheet slides up, and the card form fades in over a spinner once it has loaded.
- **Installments** show only when the page allows it (`show_payments_select`) and card is offered.

