# Contributing

Thanks for helping improve `react-native-grow-wallet`. Bug reports, fixes, docs and ideas are all welcome.

## Before you start

- **Bugs and features:** search [existing issues](https://github.com/OrcanixR-D/react-native-grow-wallet/issues) first, then open one with the templates. For larger changes, open an issue before the pull request so we can agree on the approach.
- **Security problems:** don't open a public issue. See [SECURITY.md](SECURITY.md).
- **Never test with real money.** Use Grow's sandbox. Don't paste real card numbers, credentials, `authCode`s or customer details in issues or pull requests.

## Setup

Requirements: Node.js 20 or newer, and Xcode or Android Studio to run the example on a simulator.

```bash
git clone https://github.com/OrcanixR-D/react-native-grow-wallet
cd react-native-grow-wallet
npm install
cd example && npm install && cd ..
```

## Project layout

| Path | What it is |
|---|---|
| `src/` | The library: the sheet (`GrowWallet.tsx`), the UI-free client (`grow-headless.js`), icons, Google Pay bridge |
| `android/` | The optional Google Pay native module (Expo module) |
| `example/` | Expo app plus a small backend that creates sandbox payments |
| `lab/` | Browser page for trying the client next to Grow's own web SDK |
| `test/` | Client tests against a fake Grow server (no network) |
| `website/` | The documentation site (VitePress) |
| `docs/` | Behaviour notes and the Grow protocol write-up, also shown on the site |

## Checks

Run these before opening a pull request. CI runs the same ones.

```bash
npm run typecheck
npm test
npm run build
cd example && npx tsc --noEmit && npm run lint
```

To try a change in the app:

```bash
cd example
npm run server   # sandbox backend
npm start        # Metro; scan the QR code with Expo Go
```

Docs site:

```bash
cd website && npm install && npm run dev
```

## Pull requests

- Keep each pull request to one change, with a clear title.
- Add or update tests in `test/` when you change the client.
- Update the docs (README, `website/`, `docs/`) when behaviour changes, and add a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
- Say how you tested it: simulator or device, iOS or Android, which payment methods.

## Releases

Maintainers release by bumping the version and pushing the tag:

```bash
npm version patch   # or minor / major
git push --follow-tags
```

GitHub Actions publishes to npm and GitHub Packages and creates the GitHub Release.

## Code of conduct

This project follows our [Code of Conduct](CODE_OF_CONDUCT.md). By taking part, you agree to it.
