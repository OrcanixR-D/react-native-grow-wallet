import { Platform } from 'react-native';
import type { GrowSdkEnvironment } from 'react-native-grow-wallet';

// ---- sandbox / production flag ---------------------------------------------
// Set at start:   EXPO_PUBLIC_GROW_ENV=production npx expo start
// Default:        sandbox
// In development builds the demo screen also has a toggle (see App.tsx).
export type GrowEnv = 'sandbox' | 'production';

export const DEFAULT_GROW_ENV: GrowEnv =
  process.env.EXPO_PUBLIC_GROW_ENV === 'production' ? 'production' : 'sandbox';

// Which Grow client environment each flag maps to. The server uses the same
// flag to choose the matching createPaymentProcess host and credentials.
export const GROW_SDK_ENV: Record<GrowEnv, GrowSdkEnvironment> = {
  sandbox: 'SANDBOX',
  production: 'PRODUCTION',
};

// Your backend (server/index.mjs). iOS simulator reaches the Mac at localhost,
// Android emulator at 10.0.2.2. On a real phone set EXPO_PUBLIC_API_URL to
// your Mac's LAN IP, e.g. http://192.168.1.20:5180
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:5180' : 'http://localhost:5180');

// Origin the card iframe reports to. The card WebView page is loaded with this
// as its base URL, and the same value is sent to Grow as parent_domain.
export const CARD_PARENT_ORIGIN = process.env.EXPO_PUBLIC_CARD_PARENT_ORIGIN ?? 'https://localhost';
