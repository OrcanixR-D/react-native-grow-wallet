import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type Native = {
  isReadyToPay(environment: string, requestJson: string): Promise<boolean>;
  loadPaymentData(environment: string, requestJson: string): Promise<string>;
};

// Present only in an Android development/production build (not Expo Go, not iOS).
const native =
  Platform.OS === "android"
    ? requireOptionalNativeModule<Native>("GrowGooglePay")
    : null;

export type GooglePayEnvironment = "TEST" | "PRODUCTION";

/** True when this build includes the native Google Pay module. */
export const hasGooglePayModule = native != null;

/** Google Pay's isReadyToPay. false when the module or Play services is missing. */
export async function isReadyToPay(
  environment: GooglePayEnvironment,
  request: object,
): Promise<boolean> {
  if (!native) return false;
  try {
    return await native.isReadyToPay(environment, JSON.stringify(request));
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
  if (!native) throw new Error("Google Pay is not available in this build");
  return JSON.parse(
    await native.loadPaymentData(environment, JSON.stringify(request)),
  );
}
