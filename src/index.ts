import type { ComponentProps } from "react";
import { GrowWalletProvider } from "./GrowWallet";

// The payment sheet.
export { GrowWalletProvider, useGrowWallet } from "./GrowWallet";
export type GrowWalletProviderProps = ComponentProps<typeof GrowWalletProvider>;

// The UI-free client the sheet runs on, for apps that draw their own UI.
export {
  createGrowWallet,
  bitPaymentIdFromUrl,
  PaymentType,
  ChargeType,
  PaymentMethodName,
} from "./grow-headless";
export type {
  GrowWallet,
  GrowWalletInfo,
  GrowEvents,
  GrowSuccess,
  GrowFailure,
  GrowPaymentEvent,
  GrowBank,
  GrowDisplayField,
  GrowButtonLogos,
  GrowSdkEnvironment,
  GrowPlatform,
  LinkOrQr,
  PaymentTypeId,
} from "./grow-headless";

// Google Pay (Android, needs Expo modules in the app).
export { hasGooglePay } from "./googlePay";
export type { GooglePayEnvironment } from "./googlePay";
