# Platform support

| | Card, Bit, PayBox, bank transfer | Google Pay (Android) |
|---|:---:|:---:|
| Expo, development or production build | ✅ | ✅ |
| Expo Go | ✅ | – (needs native code) |
| Plain React Native | ✅ | – |
| Plain React Native with Expo modules | ✅ | ✅ |

Everything except Google Pay is JavaScript on top of `react-native-svg` and `react-native-webview`, so it runs wherever those two run.

## Google Pay

Google Pay ships as an optional Expo native module inside the package. Where it can't load, its button is simply not shown and nothing else changes. The button itself is Google's official one (`PayButton` from Google Play services), the same button Grow's web sheet shows.

- **Expo builds** link it automatically. Run a development build (`npx expo run:android`) or an EAS build; Expo Go can't load it.
- **Plain React Native** apps can add Expo's module system once with `npx install-expo-modules`, then rebuild. Without it, the package still works, without Google Pay.

`hasGooglePay()` tells you at runtime whether the module is available.

## Tablets

Phones and tablets use the same layout: the payment methods in Grow's order (card, Google Pay, Bit, PayBox, bank transfer), two per row. With an odd number, the last one takes the whole row: four methods are 2 + 2, three are 2 + 1, five are 2 + 2 + 1.

<img class="screenshot" src="/images/tablet.png" alt="The payment sheet on iPad" width="760">

## Web

The sheet renders in React Native Web for development previews, left to right. It is not meant as a web checkout; use Grow's web SDK on websites.

## Not supported

- **Apple Pay.** Grow's Apple Pay runs through the web SDK's domain verification, which an app can't take part in.
