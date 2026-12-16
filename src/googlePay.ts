import { Platform } from "react-native";

// Google Pay goes through this package's native Android module (an Expo
// module, android/). It is optional: apps without Expo modules (plain React
// Native without `npx install-expo-modules`), iOS, the web and Expo Go simply
// don't list Google Pay. Nothing here imports Expo, so the package bundles
// without it.

type Native = {
  isReadyToPay(environment: string, requestJson: string): Promise<boolean>;
  loadPaymentData(environment: string, requestJson: string): Promise<string>;
};

declare const require: (id: string) => any;

let cached: Native | null | undefined;

function native(): Native | null {
  if (cached !== undefined) return cached;
  if (Platform.OS !== "android") return (cached = null);
  let mod: Native | null =
    (globalThis as any).expo?.modules?.GrowGooglePay ?? null;
  if (!mod) {
    try {
      // Optional dependency: Metro leaves a failed require in try/catch to
      // runtime, so apps without expo-modules-core still bundle.
      mod =
        require("expo-modules-core").requireOptionalNativeModule(
          "GrowGooglePay",
        ) ?? null;
    } catch {
      mod = null;
    }
  }
  return (cached = mod);
}

export type GooglePayEnvironment = "TEST" | "PRODUCTION";

export type GooglePayButtonProps = {
  /** JSON array of Google Pay allowedPaymentMethods (as in isReadyToPay). */
  allowedPaymentMethods: string;
  /** Corner radius in dp. */
  radius?: number;
  onPress: () => void;
  style?: any;
};

let buttonCached: any;

/**
 * Google's official Google Pay button (a native view from the same module),
 * or null where the module isn't in the build.
 */
export function googlePayButtonView(): ((props: GooglePayButtonProps) => any) | null {
  if (buttonCached !== undefined) return buttonCached;
  if (!native()) return (buttonCached = null);
  // A build without the view (an older native build) would still get a
  // component back, which can't render: check Expo's view config first.
  const getViewConfig = (globalThis as any).expo?.getViewConfig;
  if (typeof getViewConfig === "function" && !getViewConfig("GrowGooglePay"))
    return (buttonCached = null);
  try {
    buttonCached =
      require("expo-modules-core").requireNativeViewManager("GrowGooglePay") ??
      null;
  } catch {
    buttonCached = null;
  }
  return buttonCached;
}

/** True when this build includes the native Google Pay module. */
export function hasGooglePay(): boolean {
  return native() != null;
}

/** Google Pay's isReadyToPay. false when the module or Play services is missing. */
export async function isReadyToPay(
  environment: GooglePayEnvironment,
  request: object,
): Promise<boolean> {
  const m = native();
  if (!m) return false;
  try {
    return await m.isReadyToPay(environment, JSON.stringify(request));
  } catch {
    return false;
  }
}

/**
 * Opens the Google Pay sheet and returns Google's PaymentData object.
 * Rejects with an error whose code is "CANCELED" when the user closes it.
 */
export async function loadPaymentData(
  environment: GooglePayEnvironment,
  request: object,
): Promise<any> {
  const m = native();
  if (!m) throw new Error("Google Pay is not available in this build");
  return JSON.parse(
    await m.loadPaymentData(environment, JSON.stringify(request)),
  );
}
