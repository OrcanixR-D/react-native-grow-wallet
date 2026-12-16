# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Documentation site on GitHub Pages.
- Releases are also published to GitHub Packages as `@orcanixr-d/react-native-grow-wallet`, and each version gets a GitHub Release.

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

[Unreleased]: https://github.com/OrcanixR-D/react-native-grow-wallet/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/OrcanixR-D/react-native-grow-wallet/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/OrcanixR-D/react-native-grow-wallet/releases/tag/v0.1.0
