# Going to production

A checklist for moving from Grow's sandbox to real payments.

## Before you switch

- [ ] **Confirm with Grow.** This package uses Grow's undocumented client endpoints. Ask Grow whether your app may call them directly.
- [ ] **Run every method on the sandbox** on a real iPhone and Android phone, including the real Bit app.
- [ ] **Webhook in place.** Your `notifyUrl` handler verifies the call, fulfils the order and calls `approveTransaction`.
- [ ] **Production credentials on the server only.** Your production `userId` and `pageCode` live in server configuration, never in the app.

## Switch

1. Create payments on `https://secure.meshulam.co.il` from your server.
2. Set `environment="PRODUCTION"` in the app.
3. Make sure the app can't ask your server for sandbox payments in production builds.

## Google Pay in production

Google Pay `PRODUCTION` in a native app needs your app approved in Google's Pay & Wallet Console for Grow's merchant ID, which only Grow can arrange. Until then, leave `googlePayEnvironment` on `TEST` or keep Google Pay off for production.

## Known limitations

- Grow's client endpoints are **undocumented** and may change with any Grow SDK release.
- In Grow's sandbox, a Google Pay payment made with Google's `TEST` cards is refused at the charge step (error 103, "נא לפנות למנהל מערכת 3144*"). The Google Pay sheet itself opens and works.
- In Grow's sandbox, a bank transfer to the simulator bank (41) is accepted, but Grow never returns the bank's link, so the sheet waits until the customer cancels. Grow's own web sheet does the same.
- The card form's success message has not been tested with a real card yet.
- Bit's return to the app is undocumented by Grow and Bit.

Found something? [Open an issue](https://github.com/OrcanixR-D/react-native-grow-wallet/issues/new/choose).
