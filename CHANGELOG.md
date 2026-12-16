# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-16

### Added

- Documentation site on GitHub Pages.
- Releases are also published to GitHub Packages as `@orcanixr-d/react-native-grow-wallet`, and each version gets a GitHub Release.
- Grow's bank-transfer explainer ("איך משלמים בהעברה בנקאית?": three steps and "הבנתי, אפשר להתחיל!") before the bank form, as in Grow's sheet. Grow's `<b>` marks in its texts show as bold, and each step has a phone icon in the style of Grow's.

### Changed

- The sheet's header matches Grow's: a `סה"כ לתשלום` label over the amount, shown as Grow sends it with the shekel sign before it (`₪1000`). The business name is no longer shown; Grow's sheet doesn't show it either. It is still passed to Google Pay as the merchant name.
- Google Pay uses Google's official button (Google Play services' `PayButton`, dark, the "G Pay" mark), as Grow's sheet does. Builds without the updated native module fall back to the drawn button.
- The bank form gets a taller sheet (90% of the screen) and no longer scrolls as a whole: the open bank or branch list fills the free height and scrolls inside, and the send button stays in view. With the keyboard up, each of the four fields (bank search, branch search, account number, account holder) stays above it: the texts above hide, the chosen bank and branch shrink to one line, and the account fields hide while searching a branch.
- Loading: opening a payment shows a pulsing outline of the methods screen (sum, title, installments, buttons) instead of a spinner, and the buttons fade in where the outline was. Other waits use our own navy spinner, the same on iOS and Android, instead of the system one. The pulse stops when the system's Reduce Motion is on.
- Faster opening: Grow's runtime files and button art are fetched once when the app starts and shared by every payment, so Pay goes straight to Grow's page data and the button art shows at once. Google's `isReadyToPay` now runs alongside PayBox's start instead of after it. New `preload()` and `open(authCode, { onPageData })` on the headless client.
- The account holder name starts empty instead of the buyer's name; the account may be someone else's.
- More space between the bank icon and the name in the bank list and on the bank-transfer button.
- The cancel-transaction screen uses the sheet's white background and full-width buttons; Grow's two grey panels and side-by-side buttons made the long label wrap on phones.
- Payment methods follow the order of Grow's sheet and sit two per row on phones as well as tablets, with an odd last method taking the whole row. Phones used to show bank transfer on its own row below the others.

### Fixed

- Google Pay: `chargePaymentToken` always sends `process_code`, as Grow's web SDK does. Grow's sandbox `doPayment` returns none, and Grow rejected the request without it ("חסרים נתונים:process_code").

## [0.1.1] - 2026-12-16

### Changed

- New README with badges, screenshots and API tables.
- Published from GitHub Actions through npm trusted publishing, with a provenance statement.

## [0.1.0] - 2026-12-16

First public release.

### Added

- `GrowWalletProvider` and `useGrowWallet()`: a native payment sheet for Grow (Meshulam) with credit card, Bit, PayBox, bank transfer and Google Pay on Android.
- Bit returning to the app through `returnUrl`, including when the system closed the app.
- Events matching Grow's web SDK: `onSuccess`, `onFailure`, `onError`, `onTimeout`, `onPaymentStart`, `onPaymentCancel`, `onWalletChange`, `onTick`.
- Installments, customer fields and Grow's cancel screen, following the web SDK.
- Two-column payment methods on tablets.
- `createGrowWallet()`: the UI-free client, for custom interfaces.
- Optional Google Pay native module; works in plain React Native without it.
- `SANDBOX` and `PRODUCTION` environments on `sandbox.meshulam.co.il` and `secure.meshulam.co.il`.

[Unreleased]: https://github.com/OrcanixR-D/react-native-grow-wallet/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/OrcanixR-D/react-native-grow-wallet/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/OrcanixR-D/react-native-grow-wallet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/OrcanixR-D/react-native-grow-wallet/releases/tag/v0.1.0
