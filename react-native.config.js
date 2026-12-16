// The Android code in this package is an Expo module (Google Pay). Expo's
// autolinking links it in apps that have Expo modules; the React Native CLI
// must not try to, so plain React Native apps without Expo build unchanged
// (they just don't offer Google Pay).
module.exports = {
  dependency: {
    platforms: {
      android: null,
      ios: null,
    },
  },
};
