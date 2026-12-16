// Types for grow-headless.js (plain JS so the same file runs on web and React Native).

export declare const PaymentType: { CREDIT: 1; PAYBOX: 5; BIT: 6; GOOGLE_PAY: 14; BANK_TRANSFER: 15 };
export type PaymentTypeId = 1 | 5 | 6 | 14 | 15;
export declare const ChargeType: { DIRECT_DEBIT: 1; ONE_PAYMENT: 2; PAYMENTS: 4 };
export declare const PaymentMethodName: Record<PaymentTypeId, string>;

export type GrowSdkEnvironment = 'SANDBOX' | 'PRODUCTION';
export type GrowPlatform = 'web' | 'iphone' | 'android';

/** Same shape as Grow's web SDK onSuccess. */
export interface GrowSuccess {
  status: 1;
  data: {
    payment_sum: number | string;
    full_name?: string;
    payment_method: 'credit' | 'bit' | 'bank_transfer' | 'paybox' | 'google_pay';
    number_of_payments: number;
    confirmation_number?: string;
    /** Bank transfer only. */
    masav_reference?: string;
  };
}
export interface GrowFailure {
  status: 0;
  message: string;
  raw?: unknown;
}
export interface GrowPaymentEvent {
  paymentType: PaymentTypeId;
  paymentName: string;
}

export interface GrowEvents {
  onSuccess?: (r: GrowSuccess) => void;
  onFailure?: (r: GrowFailure) => void;
  onError?: (r: GrowFailure) => void;
  onTimeout?: (r: GrowFailure) => void;
  onWalletChange?: (state: 'open' | 'close') => void;
  onPaymentStart?: (r: GrowPaymentEvent) => void;
  onPaymentCancel?: (r: GrowPaymentEvent) => void;
  onTick?: (secondsLeft: number) => void;
}

export interface GrowBank {
  id: string;
  num: string;
  title: string;
  icon_path?: string;
  sort_num?: number;
}

export interface GrowWalletInfo {
  methods: PaymentTypeId[];
  sum: string;
  businessName?: string;
  customer: { full_name?: string; phone?: string; email?: string; invoice_name?: string };
  displayFields: unknown;
  extraDisplayFields: unknown;
  paymentNumOptions: number[];
  showPaymentsSelect: boolean;
  /** Grow's own UI strings (Hebrew), keyed like sdk_payment_methods__how_to_pay. */
  translations: Record<string, string>;
  /** Fixed number of payments set in createPaymentProcess, or "" when the customer may choose. */
  paymentNum: number | string;
  /** Number of payments the base request starts with (1 unless fixed). */
  basePaymentNum: number;
  isDirectDebit: boolean;
  bankList?: Record<string, GrowBank>;
  secondsLeft: number;
  raw: Record<string, unknown>;
}

export interface LinkOrQr {
  link?: string;
  qr?: string;
}

export interface GrowDisplayField {
  id: number;
  key: 'full_name' | 'phone' | 'email' | 'invoice_name' | 'invoice_license_number' | 'address';
  required: boolean;
  value: string;
}

export interface GrowButtonLogos {
  credit?: string;
  bit?: string;
  paybox?: string;
}

export interface GrowWallet {
  /**
   * Loads the wallet. opts.onPageData runs as soon as Grow's page data is in,
   * alongside the PayBox start (e.g. Google's isReadyToPay); open() waits for it.
   */
  open(
    authCode: string,
    opts?: { onPageData?: (info: GrowWalletInfo) => unknown },
  ): Promise<GrowWalletInfo>;
  /** Fetches Grow's runtime files ahead of time; resolves with the button art. Never throws. */
  preload(): Promise<GrowButtonLogos>;
  close(): void;
  setFields(fields: Record<string, string | number | undefined>): void;
  describe(): GrowWalletInfo | null;
  payCredit(opts?: { parentDomain?: string }): Promise<{ url: string }>;
  handleCreditMessage(msg: unknown): boolean;
  payBit(): Promise<LinkOrQr>;
  /** Finish a Bit payment after the app was reopened from Bit's return URL. true = paid. */
  finishBitReturn(bitPaymentId: string): Promise<boolean>;
  payPayBox(): Promise<LinkOrQr>;
  /** Grow's Google Pay settings, for Google's isReadyToPay. */
  googlePayConfig(): { environment: string; isReadyToPayRequest: object };
  /** Opens the payment at Grow; returns the PaymentDataRequest for Google's sheet. */
  startGooglePay(): Promise<{ request: object; environment: string }>;
  /** Charges Google's PaymentData at Grow. true = paid (onSuccess fired). */
  completeGooglePay(paymentData: unknown): Promise<boolean>;
  /** No argument: the user closed Google's sheet. With a message: Google Pay failed (onError). */
  abortGooglePay(error?: string): void;
  payBankTransfer(fields: {
    bank_code: string;
    branch_code?: string;
    bank_account?: string;
    account_owner_name?: string;
  }): Promise<{ isRedirect: boolean; endToEndId: string; deepLink?: string; qr?: string }>;
  /** Grow's own payment-button art (SVG markup), from its runtime template. */
  getButtonLogos(): Promise<GrowButtonLogos>;
  /** Customer fields Grow asks for before paying with this method (from display_fields). */
  displayFieldsFor(type: PaymentTypeId): GrowDisplayField[];
  getBankBranches(bankCode: string): Promise<{ branch_code: string; branch_name: string }[]>;
  validateBankAccount(f: { bank_code: string; branch_code: string; bank_account: string }): Promise<{ valid: boolean; message?: string }>;
  cancel(): Promise<boolean>;
  pause(): void;
  resume(): void;
  readonly secondsLeft: number;
  /** True while a Bit / PayBox / bank-transfer payment waits for the customer. */
  readonly paying: boolean;
  /** The Bit payment this wallet is running, or null. */
  readonly activeBitId: string | null;
  /** Grow's reason for the last refused cancel ('' if none). */
  readonly cancelMessage: string;
}

/** The Bit payment id on a URL Bit reopened the app with, or null. */
export declare function bitPaymentIdFromUrl(url: string | null | undefined): string | null;

export declare function createGrowWallet(opts?: {
  environment?: GrowSdkEnvironment;
  platform?: GrowPlatform;
  origin?: string;
  events?: GrowEvents;
  log?: (msg: string, data?: unknown) => void;
  /** Your app's URL; Bit opens it after approval instead of Grow's web finish page. */
  returnUrl?: string;
  /** Grow wallet API base URL. Default: SANDBOX https://sandbox.meshulam.co.il/api/light/web/1.0, PRODUCTION https://secure.meshulam.co.il/api/light/web/1.0. */
  apiBaseUrl?: string;
  /** List Google Pay when Grow offers it (the app can show Google's sheet). */
  googlePay?: boolean;
}): GrowWallet;
