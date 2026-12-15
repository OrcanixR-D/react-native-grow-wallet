import { Platform } from 'react-native';
import type { GrowSdkEnvironment } from './grow/grow-headless';

// ---- stage / prod flag ----------------------------------------------------
// Set at start:   EXPO_PUBLIC_GROW_ENV=prod npx expo start
// Default:        stage
// In dev builds the demo screen also has a toggle (see App.tsx).
export type GrowEnv = 'stage' | 'prod';

export const DEFAULT_GROW_ENV: GrowEnv =
  process.env.EXPO_PUBLIC_GROW_ENV === 'prod' ? 'prod' : 'stage';

// Which Grow client environment each flag maps to. The server uses the same
// flag to choose the matching createPaymentProcess host and credentials.
export const GROW_SDK_ENV: Record<GrowEnv, GrowSdkEnvironment> = {
  stage: 'DEV',
  prod: 'PRODUCTION',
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
