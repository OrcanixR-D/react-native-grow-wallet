# Payment methods

| Method | In the sheet |
|---|---|
| Credit card | Grow's hosted card form in a WebView inside the sheet. Installments when the page allows them. |
| Bit | Opens the Bit app, checks the status, and updates itself. Can [return to your app](./bit-return). |
| PayBox | Opens the PayBox app and checks the status. |
| Bank transfer | Bank and branch pickers from Grow's lists, account details, then a request the customer approves in their bank app. |
| Google Pay | Android only, through Google's native sheet, when Google says the device is ready. |

## Which methods show

The Grow payment page decides, through its settings and the `transactionTypes` you pass to `createPaymentProcess`. The sheet then hides what it can't offer:

- **Apple Pay** is not supported and never shows.
- **Google Pay** shows only on Android, only when the native module is in the app, and only when Google's `isReadyToPay` says yes.
- If **credit card is the only method**, the sheet opens the card form directly, as Grow's SDK does.

## Installments

When the page lets the customer choose, an installments row (תשלומים) with a dropdown appears above the methods. Pass a fixed `paymentNum` in `createPaymentProcess` and the row shows that number without the dropdown; `1` hides it.

Bit and bank transfer allow one payment only. They are sent as one payment and show Grow's notice.

## Customer details

Name, phone and the other customer fields are asked for only when Grow says the chosen method needs them. Leave `fullName` and `phone` out of `createPaymentProcess` and the sheet shows a required name and phone step, validated with Grow's rules.

## Cancelling

During a Bit, PayBox or bank-transfer payment, closing the sheet first shows Grow's "ביטול עסקה" (cancel transaction) screen, as the web SDK does. The customer can go back to the payment or cancel it at Grow.

More detail in [How the sheet behaves](/reference/behavior).
