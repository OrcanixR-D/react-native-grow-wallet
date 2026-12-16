// Native payment modal on top of grow-headless.js.
// Same shape as Grow's web SDK: wrap the app in <GrowWalletProvider events={...}>
// and call renderPaymentOptions(authCode) from useGrowWallet().
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SvgXml } from "react-native-svg";
import { Icon, type IconName } from "./icons";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import {
  bitPaymentIdFromUrl,
  ChargeType,
  createGrowWallet,
  PaymentType,
  type GrowEvents,
  type GrowSdkEnvironment,
  type GrowWallet,
  type GrowButtonLogos,
  type GrowDisplayField,
  type GrowWalletInfo,
  type PaymentTypeId,
} from "./grow-headless";
import {
  hasGooglePay,
  googlePayButtonView,
  isReadyToPay,
  loadPaymentData,
  type GooglePayEnvironment,
} from "./googlePay";

type WaitingMethod = "bit" | "paybox" | "bank_transfer";
type Screen =
  | { name: "loading"; text?: string }
  | { name: "methods" }
  | { name: "details"; method: PaymentTypeId; fields: GrowDisplayField[] }
  | { name: "card"; url: string }
  // Grow's "how do you pay by bank transfer?" screen, before the form.
  | { name: "bankIntro" }
  | { name: "bank" }
  | { name: "waiting"; method: WaitingMethod; link?: string; qr?: string }
  | { name: "result"; ok: boolean; title: string; detail?: string }
  // Grow's "cancel transaction?" screen; `back` is the payment screen under it.
  | { name: "confirmCancel"; back: Screen };

interface GrowWalletContext {
  renderPaymentOptions: (authCode: string) => Promise<void>;
  close: () => Promise<void>;
}

const Ctx = createContext<GrowWalletContext | null>(null);

export function useGrowWallet() {
  const ctx = useContext(Ctx);
  if (!ctx)
    throw new Error("useGrowWallet must be used inside <GrowWalletProvider>");
  return ctx;
}

// UI text. Grow sends its own strings in drawWalletPageData.translationsArr
// (Hebrew); those win. Any key missing from the response falls back to the
// defaults below, and an unknown key falls back to itself, so text never
// breaks the sheet. `app_` keys are ours (no Grow equivalent).
const HE: Record<string, string> = {
  sdk_loader__text: "אנא המתן...",
  sdk_payment_methods__how_to_pay: "איך תרצו לשלם?",
  sdk_payment_methods__sum_label: 'סה"כ לתשלום',
  sdk_payment_methods__payments_selection: "בחירת כמות תשלומים",
  sdk_payment_methods__bank_transfer_title: "העברה בנקאית",
  sdk_initial_details_title: "מילוי פרטים ראשוניים",
  sdk_customer_info_input__full_name: "שם מלא",
  sdk_customer_info_input__full_name_empty: "שם מלא הוא שדה חובה",
  sdk_customer_info_input__full_name_invalid: "שם מלא לא תקין",
  sdk_customer_info_input__phone: "טלפון נייד",
  sdk_customer_info_input__phone_empty: "טלפון נייד הוא שדה חובה",
  sdk_customer_info_input__phone_invalid: "טלפון נייד לא תקין",
  sdk_customer_info_input__email: "כתובת דוא״ל",
  sdk_customer_info_input__email_empty: "כתובת דוא״ל היא שדה חובה",
  sdk_customer_info_input__email_invalid: "כתובת דוא״ל לא תקינה",
  sdk_customer_info_input__invoice_name: "שם לחשבונית",
  sdk_customer_info_input__invoice_name_empty: "שם לחשבונית הוא שדה חובה",
  sdk_customer_info_input__invoice_license_number: "ת״ז/ח״פ לחשבונית",
  sdk_customer_info_input__invoice_license_number_empty:
    "ת״ז/ח״פ לחשבונית הוא שדה חובה",
  sdk_customer_info_input__address: "כתובת",
  sdk_customer_info_input__address_empty: "כתובת היא שדה חובה",
  sdk_customer_info__required_input_suffix: "(חובה)",
  sdk_customer_info_btn__pay_with: "תשלום באמצעות",
  sdk_customer_info_btn__pay_with_credit_card: "לתשלום בכרטיס אשראי",
  sdk_customer_info_btn__pay_with_bank_transfer: "לתשלום בהעברה בנקאית",
  sdk_customer_info_input__bank_account_empty: "מספר חשבון הוא שדה חובה",
  sdk_customer_info_input__account_owner_name_empty: "שם חשבון הוא שדה חובה",
  sdk_bank_transer_how_to_pay_title: "איך משלמים בהעברה בנקאית?",
  sdk_bank_transfer_first_instruction: "<b>ממלאים</b> את פרטי חשבון הבנק שלך",
  sdk_bank_transfer_second_instruction:
    "<b>נכנסים</b> תוך 10 דקות לחשבון באתר או באפליקציית הבנק",
  sdk_bank_transfer_third_instruction:
    "<b>מאשרים</b> את בקשת התשלום שתופיע בחשבון שלך",
  sdk_bank_transfer_money_pass_after_confirmation:
    "הכסף יעבור רק אחרי אישור בקשת התשלום",
  sdk_bank_transfer_lets_start_btn: "הבנתי, אפשר להתחיל!",
  sdk_bank_transfer_form_instructions_title: "יש למלא את פרטי חשבון הבנק שלך",
  sdk_bank_transfer_form_instructions_description:
    "הכסף יעבור רק אחרי אישור של בקשת התשלום מתוך חשבון הבנק שלך",
  sdk_bank_transfer_form_request_btn: "שליחת הבקשה לחשבון שלך",
  sdk_bank_transfer_request_pending_title:
    "בקשת תשלום ממתינה לאישור בחשבון הבנק שלך",
  sdk_bank_transfer_request_pending_first_instruction:
    "להיכנס לחשבון דרך אתר/אפליקציית הבנק",
  sdk_bank_transfer_request_pending_second_instruction: "לאשר את בקשת התשלום",
  sdk_bank_transfer_request_pending_money_pass_after_confirmation:
    "אחרי אישור הבקשה בחשבון הבנק, הכסף יעבור ויישלח לך SMS עם פרטי העסקה",
  sdk_bit_qr_code__header: "לתשלום נא לסרוק את הקוד",
  sdk_successful_payment__header: "התשלום בוצע בהצלחה!",
  sdk_successful_payment__confirmation_number:
    "אישור תשלום {confirmation_number}",
  sdk_successful_payment__confirm_btn: "אישור",
  sdk_error_message__payment_has_failed: "תשלום נכשל",
  sdk_error_message__payment_is_canceled: "תהליך התשלום בוטל",
  sdk_error_message__general_fetch_error: "אירעה שגיאה בתהליך",
  sdk_error_message__configuration_error: "שגיאה בהגדרת הארנק",
  sdk_image_alt__close_wallet: "סגור את הארנק",
  sdk_cancel_transaction_popup_title: "ביטול עסקה",
  sdk_cancel_transaction_title: "האם אתה בטוח שאתה רוצה לבטל את העסקה?",
  sdk_cancel_transaction_btn: "בטל את העסקה",
  sdk_dismiss_btn: "לא, התחרטתי",
  app_payment: "תשלום",
  app_credit_card: "כרטיס אשראי",
  app_timeout: "זמן התשלום הסתיים",
  app_cancelling: "מבטל את הבקשה...",
  app_finishing_bit: "משלים את התשלום בביט...",
  app_back_to_methods: "חזרה לאמצעי התשלום",
  app_waiting_bit: "ממתין לאישור התשלום בביט",
  app_waiting_paybox: "ממתין לאישור התשלום ב-PayBox",
  app_waiting_hint: "אחרי האישור חוזרים לכאן, המסך יתעדכן לבד.",
  app_open_again: "פתיחת {app} שוב",
  app_cancel_and_choose: "ביטול ובחירת אמצעי תשלום אחר",
  app_secure: "תשלום מאובטח באמצעות Grow",
  app_no_methods: "אין אמצעי תשלום זמינים בדף זה",
  app_field_required: "{field} הוא שדה חובה",
  app_field_invalid: "{field} לא תקין",
  app_bank: "בנק",
  app_branch: "סניף",
  app_account_number: "מספר חשבון",
  app_account_owner: "שם בעל החשבון",
  app_search_bank: "חיפוש בנק",
  app_search_branch: "מספר או שם סניף",
  app_change: "שינוי",
  app_no_bank_match: "לא נמצא בנק",
  app_account_invalid: "פרטי החשבון אינם תקינים",
};

type Translate = (
  key: string,
  vars?: Record<string, string | number>,
) => string;
/** Response text first, then HE defaults, then the key itself. Never throws. */
const makeT =
  (translations?: Record<string, unknown>): Translate =>
  (key, vars) => {
    const fromGrow = translations?.[key];
    let out =
      typeof fromGrow === "string" && fromGrow.trim()
        ? fromGrow
        : (HE[key] ?? key);
    for (const [k, v] of Object.entries(vars ?? {}))
      out = out.replace(`{${k}}`, String(v));
    return out;
  };
/** Like t(), but undefined when neither Grow nor HE has the key. */
const hasText = (t: Translate, key: string) =>
  t(key) === key ? undefined : t(key);

const METHOD_META: Record<
  PaymentTypeId,
  { label: (t: Translate) => string; app: string; icon: IconName }
> = {
  1: {
    label: (t) => t("app_credit_card"),
    app: "כרטיס אשראי",
    icon: "card",
  },
  6: { label: () => "ביט", app: "ביט", icon: "phone-check" },
  15: {
    label: (t) => t("sdk_payment_methods__bank_transfer_title"),
    app: "אפליקציית הבנק",
    icon: "bank",
  },
  5: { label: () => "PayBox", app: "PayBox", icon: "wallet" },
  14: { label: () => "Google Pay", app: "Google Pay", icon: "contactless" },
};
const WAITING_TYPE: Record<WaitingMethod, PaymentTypeId> = {
  bit: 6,
  paybox: 5,
  bank_transfer: 15,
};

// Field rules copied from Grow's runtime (full name = two words, Israeli mobile).
const FIELD_RULES: Partial<Record<GrowDisplayField["key"], RegExp>> = {
  full_name:
    /^[a-zA-Z֐-׾Ѐ-ӿ؀-ۿ“'"׳-]{2,}( {1,2}[a-zA-Z֐-׾Ѐ-ӿ؀-ۿ“'"׳-]{2,}){1,}$/,
  phone: /^(?:(0(?:50|51|52|53|54|55|57|58|72|73|74|76|77|78)[-]?[0-9]{7}))$/,
  email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
};
const FIELD_ICON: Record<GrowDisplayField["key"], IconName> = {
  full_name: "user",
  phone: "phone",
  email: "mail",
  invoice_name: "document",
  invoice_license_number: "id-card",
  address: "pin",
};

function IconBadge({
  icon,
  color,
  size = 22,
}: {
  icon: IconName;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={[
        s.badge,
        {
          backgroundColor: `${color}1A`,
          width: size * 1.9,
          height: size * 1.9,
          borderRadius: size * 0.55,
        },
      ]}
    >
      <Icon name={icon} size={size} color={color} />
    </View>
  );
}

// Origins allowed to post the card result (same list as Grow's runtime).
const CARD_ORIGINS = [
  "https://plus.meshulam.co.il",
  "https://dev.meshulam.co.il",
  "https://sandbox.meshulam.co.il",
  "https://meshulam.co.il",
  "https://sdk.meshulam.co.il",
  "https://secure.meshulam.co.il",
];

const devicePlatform = () =>
  Platform.OS === "ios"
    ? "iphone"
    : Platform.OS === "android"
      ? "android"
      : "web";

export function GrowWalletProvider({
  environment,
  cardParentOrigin,
  googlePayEnvironment,
  returnUrl,
  apiBaseUrl,
  events,
  log,
  children,
}: {
  environment: GrowSdkEnvironment;
  cardParentOrigin: string;
  /**
   * Google Pay environment for the native sheet. Default: TEST with Grow's
   * SANDBOX environment (Google's test cards, no real card), else Grow's value.
   */
  googlePayEnvironment?: GooglePayEnvironment;
  /**
   * Your app's own URL (e.g. from expo-linking's createURL). After the customer
   * approves in Bit, Bit opens it instead of Grow's web finish page.
   */
  returnUrl?: string;
  /**
   * Grow wallet API base URL.
   * Default: SANDBOX https://sandbox.meshulam.co.il/api/light/web/1.0,
   * PRODUCTION https://secure.meshulam.co.il/api/light/web/1.0.
   */
  apiBaseUrl?: string;
  events?: GrowEvents;
  log?: (msg: string, data?: unknown) => void;
  children: React.ReactNode;
}) {
  const walletRef = useRef<GrowWallet | null>(null);
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const logRef = useRef(log);
  logRef.current = log;
  // Grow says PRODUCTION even on its sandbox; on SANDBOX use Google's TEST cards.
  const gpayEnvRef = useRef<(grow: string) => GooglePayEnvironment>(
    () => "TEST",
  );
  gpayEnvRef.current = (grow) =>
    googlePayEnvironment ??
    (environment === "PRODUCTION" && String(grow).toUpperCase() === "PRODUCTION"
      ? "PRODUCTION"
      : "TEST");

  const [visible, setVisible] = useState(false);
  const visibleRef = useRef(false);
  visibleRef.current = visible;
  // One sheet height (share of the window) for every screen but the bank
  // form, which is taller so the bank search has room for its list.
  const { height: winH } = useWindowDimensions();
  const anim = useState(() => new Animated.Value(0))[0];
  const animateTo = useCallback(
    (to: 0 | 1, done?: () => void) =>
      Animated.timing(anim, {
        toValue: to,
        duration: to ? 320 : 220,
        easing: to ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => finished && done?.()),
    [anim],
  );
  // Slide in whenever the sheet is shown (Modal's onShow is not reliable on every platform).
  useEffect(() => {
    if (visible) animateTo(1);
  }, [visible, animateTo]);
  const [screen, setScreen] = useState<Screen>({ name: "loading" });
  const tall = screen.name === "bank";
  const sheetH = Math.round(winH * (tall ? SHEET_SHARE_TALL : SHEET_SHARE));
  // Ease the height change instead of jumping (set before this render commits).
  const tallRef = useRef(tall);
  if (tallRef.current !== tall) {
    tallRef.current = tall;
    if (visibleRef.current)
      LayoutAnimation.configureNext(
        LayoutAnimation.create(220, "easeInEaseOut", "scaleY"),
      );
  }
  const [info, setInfo] = useState<GrowWalletInfo | null>(null);
  // Opening a payment: no page data yet, plain loading. Shows the skeleton.
  const firstLoad = screen.name === "loading" && !screen.text && !info;
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  // Number of payments: the customer's choice, or the merchant's fixed number.
  // Refs mirror state for flows that run before the next render.
  const [paymentNum, setPaymentNum] = useState(1);
  const payNumRef = useRef(1);
  const infoRef = useRef<GrowWalletInfo | null>(null);
  const choosePaymentNum = (n: number) => {
    payNumRef.current = n;
    setPaymentNum(n);
  };
  // A notice from Grow shown above the current screen: Bit and bank transfer
  // allow a single payment only, or Grow refused a cancel (already paid).
  const [singleNote, setSingleNote] = useState<string | null>(null);
  const [logos, setLogos] = useState<GrowButtonLogos>({});
  const t = useMemo(() => makeT(info?.translations), [info]);
  // Event callbacks are created before the strings arrive; read them via a ref.
  const tRef = useRef(t);
  tRef.current = t;
  // The screen before a cancel, to return to if Grow refuses it.
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Cancel the Bit / PayBox / bank payment in progress, as Grow's SDK does
  // before leaving it. Grow refuses when the payment already went through;
  // then status checks run again (onSuccess follows), so put the previous
  // screen back with Grow's reason and report false.
  const cancelPayment = useCallback(async (w: GrowWallet, back?: Screen) => {
    const prev = back ?? screenRef.current;
    setScreen({ name: "loading", text: tRef.current("app_cancelling") });
    const ok = await w.cancel().catch(() => true);
    if (!ok) {
      // An event (success, error) may have replaced the loader meanwhile.
      setScreen((cur) => (cur.name === "loading" ? prev : cur));
      setSingleNote(w.cancelMessage || null);
    }
    return ok;
  }, []);

  // Stop timers and polling if the provider unmounts (app reload, navigation).
  useEffect(
    () => () => {
      walletRef.current?.close();
      walletRef.current = null;
    },
    [],
  );

  // Pause polling in the background, resume when the user comes back from Bit / PayBox / bank app.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") walletRef.current?.resume();
      else if (s === "background") walletRef.current?.pause();
    });
    return () => sub.remove();
  }, []);

  const showResult = (ok: boolean, title: string, detail?: string) =>
    setScreen({ name: "result", ok, title, detail });

  // One wallet client wired to the modal and the app's events.
  const makeWallet = useCallback(() => {
    const forward = <K extends keyof GrowEvents>(k: K) =>
      eventsRef.current?.[k];
    return createGrowWallet({
      environment,
      platform: devicePlatform(),
      origin: cardParentOrigin.replace(/^https?:\/\//, ""),
      googlePay: hasGooglePay(),
      returnUrl,
      apiBaseUrl,
      // Events are forwarded below; skip the client's own copies of them.
      log: (m, d) => !m.startsWith("event ") && logRef.current?.(m, d),
      events: {
        onSuccess: (r) => {
          const tt = tRef.current;
          const conf = r.data.confirmation_number;
          showResult(
            true,
            tt("sdk_successful_payment__header"),
            conf
              ? tt("sdk_successful_payment__confirmation_number", {
                  confirmation_number: conf,
                })
              : undefined,
          );
          forward("onSuccess")?.(r);
        },
        onFailure: (r) => {
          showResult(
            false,
            tRef.current("sdk_error_message__payment_has_failed"),
            r.message,
          );
          forward("onFailure")?.(r);
        },
        onError: (r) => {
          showResult(
            false,
            tRef.current("sdk_error_message__general_fetch_error"),
            r.message,
          );
          forward("onError")?.(r);
        },
        onTimeout: (r) => {
          showResult(false, tRef.current("app_timeout"));
          forward("onTimeout")?.(r);
        },
        onWalletChange: (s) => forward("onWalletChange")?.(s),
        onPaymentStart: (r) => forward("onPaymentStart")?.(r),
        onPaymentCancel: (r) => forward("onPaymentCancel")?.(r),
        onTick: setSecondsLeft,
      },
    });
  }, [environment, cardParentOrigin, returnUrl, apiBaseUrl]);

  // Bit reopened the app with the payment id on our return URL. If this
  // wallet still runs that payment, its status checks finish it. If the app
  // was closed meanwhile (opened from scratch), finish it here, as Grow's own
  // finish page would, and show the result.
  const handledBits = useRef(new Set<string>());
  const finishBitFromUrl = useCallback(
    async (url: string | null | undefined) => {
      const id = bitPaymentIdFromUrl(url);
      if (!id || handledBits.current.has(id)) return;
      handledBits.current.add(id);
      if (walletRef.current?.activeBitId === id) {
        walletRef.current.resume();
        return;
      }
      walletRef.current?.close();
      const wallet = makeWallet();
      walletRef.current = wallet;
      setInfo(null);
      infoRef.current = null;
      setSecondsLeft(0);
      setScreen({ name: "loading", text: tRef.current("app_finishing_bit") });
      if (!visibleRef.current) anim.setValue(0);
      else animateTo(1);
      setVisible(true);
      await wallet.finishBitReturn(id);
    },
    [makeWallet, anim, animateTo],
  );
  useEffect(() => {
    Linking.getInitialURL()
      .then(finishBitFromUrl)
      .catch(() => {});
    const sub = Linking.addEventListener("url", (e) => finishBitFromUrl(e.url));
    return () => sub.remove();
  }, [finishBitFromUrl]);

  // Fetch Grow's runtime files and button art when the app starts, so the
  // first Pay goes straight to the page data and shows the button art at once.
  useEffect(() => {
    let live = true;
    makeWallet()
      .preload()
      .then((l) => live && Object.keys(l).length && setLogos(l));
    return () => {
      live = false;
    };
  }, [makeWallet]);

  const renderPaymentOptions = useCallback(
    async (authCode: string) => {
      walletRef.current?.close();
      const wallet = makeWallet();
      walletRef.current = wallet;
      // Same button art as Grow's web wallet; text labels until (or unless) it loads.
      wallet.getButtonLogos().then((l) => Object.keys(l).length && setLogos(l));
      setInfo(null);
      setSecondsLeft(0);
      setScreen({ name: "loading" });
      if (!visibleRef.current) anim.setValue(0);
      else animateTo(1); // reopened while still showing or closing
      setVisible(true);
      try {
        // As Grow's SDK: show Google Pay only when Google says it can pay
        // here. Asked as soon as the page data is in, alongside PayBox's start.
        let gpayReady: Promise<boolean> | null = null;
        let i = await wallet.open(authCode, {
          onPageData: (pre) => {
            if (!pre.methods.includes(PaymentType.GOOGLE_PAY)) return;
            const cfg = wallet.googlePayConfig();
            gpayReady = isReadyToPay(
              gpayEnvRef.current(cfg.environment),
              cfg.isReadyToPayRequest,
            );
            return gpayReady;
          },
        });
        if (i.methods.includes(PaymentType.GOOGLE_PAY)) {
          const ready = (await gpayReady) ?? false;
          logRef.current?.("Google Pay isReadyToPay", ready);
          if (!ready)
            i = {
              ...i,
              methods: i.methods.filter((m) => m !== PaymentType.GOOGLE_PAY),
            };
        }
        if (walletRef.current !== wallet) return; // reopened meanwhile
        setInfo(i);
        setSecondsLeft(i.secondsLeft);
        setValues(
          Object.fromEntries(
            Object.entries(i.customer ?? {}).map(([k, v]) => [
              k,
              v == null ? "" : String(v),
            ]),
          ),
        );
        infoRef.current = i;
        payNumRef.current = i.basePaymentNum;
        setPaymentNum(i.basePaymentNum);
        setSingleNote(null);
        setScreen({ name: "methods" });
        // As Grow's SDK: credit is the only method and nothing to choose →
        // open it straight away (Bit, PayBox and bank still wait for a tap).
        if (onlyCredit(i) && !canChoosePayments(i)) {
          chooseRef.current(i.methods[0]);
        }
      } catch (e: any) {
        // onFailure already moved us to the result screen; keep a fallback.
        setScreen((s) =>
          s.name === "result"
            ? s
            : {
                name: "result",
                ok: false,
                title: makeT()("sdk_error_message__configuration_error"),
                detail: e?.message,
              },
        );
      }
    },
    [makeWallet, anim, animateTo],
  );

  // A Bit / PayBox / bank payment in progress is cancelled first: if it already
  // went through, the sheet stays open and its success still arrives. Anything
  // else hides at once.
  const close = useCallback(async () => {
    const w = walletRef.current;
    if (w?.paying) {
      if (!(await cancelPayment(w))) return;
      if (walletRef.current !== w) return; // reopened meanwhile
    }
    walletRef.current = null;
    animateTo(0, () => !walletRef.current && setVisible(false));
    if (w) {
      try {
        await w.cancel();
      } catch {}
      w.close();
    }
  }, [animateTo, cancelPayment]);

  // As Grow's SDK: leaving a Bit / PayBox / bank payment (X, backdrop, back
  // button, "cancel and choose another") first asks "cancel the transaction?".
  const askCancel = () =>
    setScreen((cur) =>
      cur.name === "confirmCancel" ? cur : { name: "confirmCancel", back: cur },
    );

  // "בטל את העסקה": cancel at Grow, then back to the payment methods.
  const approveCancel = async () => {
    const cur = screenRef.current;
    const w = walletRef.current;
    if (!w || cur.name !== "confirmCancel") return;
    if (!(await cancelPayment(w, cur.back))) return;
    setSingleNote(null);
    // A timeout (the session ran out during the payment) may already show.
    setScreen((now) => (now.name === "loading" ? { name: "methods" } : now));
  };
  const approveRef = useRef(approveCancel);
  approveRef.current = approveCancel;

  // "לא, התחרטתי": back to the payment, which kept running meanwhile.
  const declineCancel = () =>
    setScreen((cur) => (cur.name === "confirmCancel" ? cur.back : cur));

  // Grow's SDK times out on this screen too: the time ran out while asking,
  // so cancel the payment (the timeout follows from the client).
  useEffect(() => {
    if (secondsLeft === 0 && screenRef.current.name === "confirmCancel")
      approveRef.current();
  }, [secondsLeft]);

  const backToMethods = () => {
    if (walletRef.current?.paying) askCancel();
    else setScreen({ name: "methods" });
  };

  // X, backdrop tap and the Android back button.
  const requestClose = () => {
    if (screenRef.current.name === "confirmCancel") declineCancel();
    else if (walletRef.current?.paying) askCancel();
    else close();
  };

  const openLink = (link?: string) => {
    if (link)
      Linking.openURL(link).catch((e) =>
        logRef.current?.("openURL failed", String(e)),
      );
  };

  // As in Grow's SDK (we/Pe/Ae/Ee in its runtime): ask for customer fields only
  // when display_fields lists some for this method; otherwise pay right away.
  const choose = (m: PaymentTypeId) => {
    const w = walletRef.current;
    if (!w) return;
    const fields = w.displayFieldsFor(m);
    if (fields.length) return setScreen({ name: "details", method: m, fields });
    start(m);
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  const start = async (
    m: PaymentTypeId,
    fieldValues: Record<string, string> = {},
  ) => {
    const w = walletRef.current;
    if (!w) return;
    // Grow's rules: installments for card and PayBox; Bit and bank transfer
    // go as one payment. Direct debit keeps the merchant's number as is.
    const inf = infoRef.current;
    const n = payNumRef.current;
    const singleOnly =
      (m === PaymentType.BIT || m === PaymentType.BANK_TRANSFER) && n > 1;
    const num = singleOnly ? 1 : n;
    w.setFields({
      ...fieldValues,
      ...(inf?.isDirectDebit
        ? {}
        : {
            payment_num: num,
            type_id: num > 1 ? ChargeType.PAYMENTS : ChargeType.ONE_PAYMENT,
          }),
    });
    setSingleNote(
      singleOnly && !inf?.isDirectDebit
        ? t(
            m === PaymentType.BIT
              ? "sdk_customer_info_input__no_payments"
              : "sdk_bank_transfer_input__no_payments",
          )
        : null,
    );
    try {
      // As Grow's sheet: the explainer first, then the bank form.
      if (m === PaymentType.BANK_TRANSFER)
        return setScreen({ name: "bankIntro" });
      setScreen({ name: "loading" });
      if (m === PaymentType.CREDIT) {
        const { url } = await w.payCredit({ parentDomain: cardParentOrigin });
        setScreen({ name: "card", url });
      } else if (m === PaymentType.GOOGLE_PAY) {
        await payGoogle(w);
      } else {
        const r =
          m === PaymentType.BIT ? await w.payBit() : await w.payPayBox();
        const method: WaitingMethod = m === PaymentType.BIT ? "bit" : "paybox";
        setScreen({ name: "waiting", method, link: r.link, qr: r.qr });
        openLink(r.link);
      }
    } catch (e: any) {
      setScreen((s) =>
        s.name === "result"
          ? s
          : {
              name: "result",
              ok: false,
              title: t("sdk_error_message__general_fetch_error"),
              detail: e?.message,
            },
      );
    }
  };

  // Grow's flow: doPayment, Google's sheet, then chargePaymentToken.
  const payGoogle = async (w: GrowWallet) => {
    const { request, environment: growEnv } = await w.startGooglePay();
    const env = gpayEnvRef.current(growEnv);
    logRef.current?.(`Google Pay sheet (${env})`, request);
    let data: unknown;
    try {
      data = await loadPaymentData(env, request);
    } catch (e: any) {
      if (e?.code === "CANCELED") {
        // Closed by the user: back to the methods, as Grow's SDK does.
        w.abortGooglePay();
        if (walletRef.current === w)
          setScreen((cur) =>
            cur.name === "loading" ? { name: "methods" } : cur,
          );
        return;
      }
      logRef.current?.("Google Pay error", e?.message);
      w.abortGooglePay(e?.message || "");
      return;
    }
    await w.completeGooglePay(data);
  };

  const payBank = async (f: {
    bank_code: string;
    branch_code?: string;
    bank_account?: string;
    account_owner_name?: string;
  }) => {
    const w = walletRef.current;
    if (!w) return;
    setScreen({ name: "loading" });
    try {
      const r = await w.payBankTransfer(f);
      setScreen({
        name: "waiting",
        method: "bank_transfer",
        link: r.deepLink,
        qr: r.qr,
      });
      openLink(r.deepLink);
    } catch (e: any) {
      // Cancelled or closed while waiting for the bank's link: nothing to show.
      if (e?.name === "AbortError") return;
      setScreen((s) =>
        s.name === "result"
          ? s
          : {
              name: "result",
              ok: false,
              title: t("sdk_error_message__general_fetch_error"),
              detail: e?.message,
            },
      );
    }
  };

  const onCardMessage = (e: WebViewMessageEvent) => {
    try {
      const { origin, data } = JSON.parse(e.nativeEvent.data);
      logRef.current?.("card postMessage", { origin, data });
      if (!CARD_ORIGINS.includes(origin)) return;
      walletRef.current?.handleCreditMessage(
        typeof data === "string" ? JSON.parse(data) : data,
      );
    } catch {}
  };

  const ctx = useMemo(
    () => ({ renderPaymentOptions, close }),
    [renderPaymentOptions, close],
  );

  const timer =
    secondsLeft > 0
      ? `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`
      : "";

  return (
    <Ctx.Provider value={ctx}>
      {children}
      {/* The Modal itself does not animate: the backdrop fades and the sheet slides on their own. */}
      <Modal
        visible={visible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={requestClose}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, s.backdrop, { opacity: anim }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={requestClose} />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={s.sheetHost}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              s.sheet,
              s.rtl,
              { height: sheetH },
              {
                transform: [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [sheetH + 40, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={s.handle} />
            {screen.name === "confirmCancel" ? null : (
              <>
                <View style={s.header}>
                  <View style={{ flex: 1 }}>
                    {!info && firstLoad ? (
                      <Pulse style={s.skelSum}>
                        <View style={[s.bone, { width: 84, height: 16 }]} />
                        <View style={[s.bone, { width: 64, height: 28 }]} />
                      </Pulse>
                    ) : null}
                    {info ? (
                      <Text style={s.sumLabel} numberOfLines={1}>
                        {t("sdk_payment_methods__sum_label")}
                      </Text>
                    ) : null}
                    {/* Like Grow's sheet: the sum as Grow sends it, then a smaller shekel sign. */}
                    {!info && firstLoad ? null : (
                      <Text style={s.title}>
                        {info ? (
                          <>
                            <Text style={s.shekel}>₪</Text>
                            {String(info.sum)}
                          </>
                        ) : (
                          t("app_payment")
                        )}
                      </Text>
                    )}
                  </View>
                  <View style={s.row}>
                    {!!timer && screen.name !== "result" && (
                      <View
                        style={[
                          s.timerPill,
                          secondsLeft <= 60 && s.timerPillLow,
                        ]}
                      >
                        <Icon
                          name="timer"
                          size={14}
                          color={secondsLeft <= 60 ? "#c2410c" : "#6b7385"}
                        />
                        <Text
                          style={[
                            s.timer,
                            secondsLeft <= 60 && { color: "#c2410c" },
                          ]}
                        >
                          {timer}
                        </Text>
                      </View>
                    )}
                    <Pressable
                      onPress={requestClose}
                      hitSlop={12}
                      accessibilityLabel={t("sdk_image_alt__close_wallet")}
                      style={s.closeBtn}
                    >
                      <Icon name="close" size={20} color="#4a5263" />
                    </Pressable>
                  </View>
                </View>
                <View style={s.divider} />
              </>
            )}

            {/* Screen content fills the space between header and footer. */}
            <View style={s.body}>
              {screen.name === "confirmCancel" && (
                <ConfirmCancel
                  t={t}
                  onApprove={approveCancel}
                  onDecline={declineCancel}
                />
              )}
              {singleNote &&
              (screen.name === "waiting" ||
                screen.name === "bankIntro" ||
                screen.name === "bank") ? (
                <View style={s.note}>
                  <Icon name="info" size={18} color="#050533" />
                  <Text style={s.noteText}>{singleNote}</Text>
                </View>
              ) : null}
              {firstLoad ? (
                <MethodsSkeleton label={t("sdk_loader__text")} />
              ) : screen.name === "loading" ? (
                <View style={s.center}>
                  <Spinner size={40} />
                  <Text style={s.muted}>
                    {screen.text ?? t("sdk_loader__text")}
                  </Text>
                </View>
              ) : null}

              {screen.name === "methods" && info && (
                <FadeIn>
                  <ScrollView
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                  >
                    <Text style={s.sectionTitle}>
                      {t("sdk_payment_methods__how_to_pay")}
                    </Text>
                    <PaymentsRow
                      info={info}
                      value={paymentNum}
                      t={t}
                      onChange={choosePaymentNum}
                    />
                    {info.methods.length === 0 ? (
                      <Text style={s.muted}>{t("app_no_methods")}</Text>
                    ) : (
                      <PaymentButtons
                        methods={info.methods}
                        googlePayMethods={googlePayMethodsJson(
                          info.methods,
                          walletRef.current,
                        )}
                        logos={logos}
                        t={t}
                        onChoose={choose}
                      />
                    )}
                  </ScrollView>
                </FadeIn>
              )}

              {screen.name === "details" && (
                <DetailsForm
                  method={screen.method}
                  fields={screen.fields}
                  values={values}
                  t={t}
                  onBack={
                    info && onlyCredit(info)
                      ? undefined
                      : () => setScreen({ name: "methods" })
                  }
                  onSubmit={(v) => {
                    setValues((old) => ({ ...old, ...v }));
                    start(screen.method, v);
                  }}
                />
              )}

              {screen.name === "card" && (
                <View style={{ flex: 1 }}>
                  {paymentNum > 1 && info ? (
                    <Text style={s.cardPayments}>
                      {paymentsTitle(info, t)}:{" "}
                      {paymentsText(info, t, paymentNum)}
                    </Text>
                  ) : null}
                  <CardForm
                    url={screen.url}
                    baseUrl={cardParentOrigin}
                    onMessage={onCardMessage}
                  />
                  {info && onlyCredit(info) ? null : (
                    <Pressable style={s.secondary} onPress={backToMethods}>
                      <Text style={s.secondaryText}>
                        {t("app_back_to_methods")}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {screen.name === "bankIntro" && (
                <BankIntro
                  t={t}
                  onStart={() => setScreen({ name: "bank" })}
                  onBack={() => setScreen({ name: "methods" })}
                />
              )}

              {screen.name === "bank" && info && (
                <BankForm
                  info={info}
                  wallet={walletRef.current}
                  t={t}
                  onSubmit={payBank}
                  onBack={() => setScreen({ name: "methods" })}
                />
              )}

              {screen.name === "waiting" && (
                <View style={s.center}>
                  {screen.qr ? (
                    <Image source={{ uri: screen.qr }} style={s.qr} />
                  ) : (
                    <BrandMark
                      type={WAITING_TYPE[screen.method]}
                      logos={logos}
                      t={t}
                    />
                  )}
                  <View style={[s.row, { marginTop: 8 }]}>
                    <Spinner size={20} />
                    <Text style={s.waitTitleInline}>
                      {screen.method === "bank_transfer"
                        ? t("sdk_bank_transfer_request_pending_title")
                        : t(
                            screen.method === "bit"
                              ? "app_waiting_bit"
                              : "app_waiting_paybox",
                          )}
                    </Text>
                  </View>
                  {screen.method === "bank_transfer" ? (
                    <View style={s.steps}>
                      {[
                        "sdk_bank_transfer_request_pending_first_instruction",
                        "sdk_bank_transfer_request_pending_second_instruction",
                      ].map((k, i) => (
                        <View key={k} style={s.stepRow}>
                          <View style={s.stepNum}>
                            <Text style={s.stepNumText}>{i + 1}</Text>
                          </View>
                          <Text style={s.stepText}>{t(k)}</Text>
                        </View>
                      ))}
                      <Text style={s.muted}>
                        {t(
                          "sdk_bank_transfer_request_pending_money_pass_after_confirmation",
                        )}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[s.muted, { textAlign: "center" }]}>
                      {screen.qr ? `${t("sdk_bit_qr_code__header")}. ` : ""}
                      {t("app_waiting_hint")}
                    </Text>
                  )}
                  {screen.link ? (
                    <Pressable
                      style={[s.primary, s.primaryRow]}
                      onPress={() => openLink(screen.link)}
                    >
                      <Icon name="external" size={18} color="#fff" />
                      <Text style={s.primaryText}>
                        {t("app_open_again", {
                          app: METHOD_META[WAITING_TYPE[screen.method]].app,
                        })}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable style={s.secondary} onPress={backToMethods}>
                    <Text style={s.secondaryText}>
                      {t("app_cancel_and_choose")}
                    </Text>
                  </Pressable>
                </View>
              )}

              {screen.name === "result" && (
                <View style={s.center}>
                  <Icon
                    name={screen.ok ? "check-circle" : "close-circle"}
                    size={72}
                    color={screen.ok ? "#1f9d55" : "#d64545"}
                  />
                  <Text style={s.waitTitle}>{screen.title}</Text>
                  {screen.detail ? (
                    <Text style={[s.muted, { textAlign: "center" }]}>
                      {screen.detail}
                    </Text>
                  ) : null}
                  <Pressable style={s.primary} onPress={close}>
                    <Text style={s.primaryText}>
                      {t("sdk_successful_payment__confirm_btn")}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Always at the bottom of the sheet, on every screen. */}
            <View style={s.footer}>
              <Icon name="shield-lock" size={14} color="#9aa1b0" />
              <Text style={s.footerText}>{t("app_secure")}</Text>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </Ctx.Provider>
  );
}

// The one web surface: Grow's hosted card form. Card digits never touch the app.
// A tiny wrapper page hosts the form in an iframe and forwards the form's
// postMessage result to React Native.
function CardForm({
  url,
  baseUrl,
  onMessage,
}: {
  url: string;
  baseUrl: string;
  onMessage: (e: WebViewMessageEvent) => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const fade = useState(() => new Animated.Value(0))[0];
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="${url.replace(/"/g, "&quot;")}" allow="payment"></iframe>
<script>window.addEventListener('message',function(e){try{window.ReactNativeWebView.postMessage(JSON.stringify({origin:e.origin,data:e.data}))}catch(_){}});</script>
</body></html>`;
  // The wrapper page loads before the iframe inside it; wait a beat so the
  // form has drawn, then fade it in over the spinner.
  const onLoadEnd = () =>
    setTimeout(() => {
      setLoaded(true);
      Animated.timing(fade, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }).start();
    }, 400);
  return (
    <View style={s.webviewWrap}>
      {!loaded && (
        <View style={[StyleSheet.absoluteFill, s.webviewLoader]}>
          <Spinner size={40} />
        </View>
      )}
      <Animated.View style={{ flex: 1, opacity: fade }}>
        <WebView
          originWhitelist={["*"]}
          source={{ html, baseUrl }}
          onMessage={onMessage}
          onLoadEnd={onLoadEnd}
          style={s.webview}
          javaScriptEnabled
          setSupportMultipleWindows={false}
        />
      </Animated.View>
    </View>
  );
}

// ---------- installments (Grow: payments-select-wrapper / predefined-payment) ----------

/** The customer may pick the number of payments (Grow's show_payments_select). */
const onlyCredit = (info: GrowWalletInfo) =>
  info.methods.length === 1 && info.methods[0] === PaymentType.CREDIT;

const canChoosePayments = (info: GrowWalletInfo) =>
  info.showPaymentsSelect && (info.paymentNumOptions?.length ?? 0) > 1;

/** Fixed by the merchant in createPaymentProcess, else null. */
const fixedPayments = (info: GrowWalletInfo) =>
  !info.showPaymentsSelect && Number(info.paymentNum) > 0
    ? Number(info.paymentNum)
    : null;

const paymentsTitle = (info: GrowWalletInfo, t: Translate) =>
  t(
    info.isDirectDebit
      ? "sdk_payment_methods__direct_debit_title"
      : "sdk_payment_methods__payments_title",
  );

/** As Grow's lt(): direct debit 180 = no limit, else "N payments". */
const paymentsText = (info: GrowWalletInfo, t: Translate, n: number) =>
  !info.isDirectDebit
    ? String(n)
    : n === 180
      ? t("sdk_direct_debit__no_limit")
      : `${n} ${t("sdk_direct_debit__payments")}`;

function PaymentsRow({
  info,
  value,
  t,
  onChange,
}: {
  info: GrowWalletInfo;
  value: number;
  t: Translate;
  onChange: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const selectable = canChoosePayments(info);
  const fixed = fixedPayments(info);
  // Grow hides the row for a fixed single payment; direct debit always shows its term.
  if (!selectable && !(fixed && (fixed > 1 || info.isDirectDebit))) return null;

  return (
    <View style={s.paymentsRow}>
      <Text style={s.paymentsTitle}>{paymentsTitle(info, t)}</Text>
      {selectable ? (
        <Pressable
          style={({ pressed }) => [s.select, pressed && { opacity: 0.7 }]}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t("sdk_payment_methods__payments_selection")}
        >
          <Text style={s.selectText}>{paymentsText(info, t, value)}</Text>
          <Icon name="chevron-down" size={20} color="#050533" />
        </Pressable>
      ) : (
        <Text style={s.fixedPayments}>{paymentsText(info, t, fixed!)}</Text>
      )}

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={s.pickerBackdrop} onPress={() => setOpen(false)}>
          {/* Inner Pressable keeps taps on the card from closing it. */}
          <Pressable style={[s.pickerCard, s.rtl]} onPress={() => {}}>
            <Text style={s.pickerTitle}>
              {t("sdk_payment_methods__payments_selection")}
            </Text>
            <ScrollView
              style={s.pickerList}
              showsVerticalScrollIndicator={false}
            >
              {info.paymentNumOptions.map((n) => {
                const on = n === value;
                return (
                  <Pressable
                    key={n}
                    style={({ pressed }) => [
                      s.pickerOption,
                      on && s.pickerOptionOn,
                      pressed && { opacity: 0.7 },
                    ]}
                    onPress={() => {
                      onChange(n);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text
                      style={[s.pickerOptionText, on && s.pickerOptionTextOn]}
                    >
                      {paymentsText(info, t, n)}
                    </Text>
                    {on ? (
                      <Icon name="check" size={20} color="#050533" />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function DetailsForm({
  method,
  fields,
  values,
  t,
  onBack,
  onSubmit,
}: {
  method: PaymentTypeId;
  fields: GrowDisplayField[];
  values: Record<string, string>;
  t: Translate;
  /** Missing when there is nothing to go back to (credit is the only method). */
  onBack?: () => void;
  onSubmit: (v: Record<string, string>) => void;
}) {
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((f) => [f.key, values[f.key] ?? f.value ?? ""]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const errs: Record<string, string> = {};
    for (const f of fields) {
      const val = (v[f.key] ?? "").trim();
      const name = t(`sdk_customer_info_input__${f.key}`);
      if (!val) {
        if (f.required)
          errs[f.key] =
            hasText(t, `sdk_customer_info_input__${f.key}_empty`) ??
            t("app_field_required", { field: name });
      } else if (FIELD_RULES[f.key] && !FIELD_RULES[f.key]!.test(val)) {
        errs[f.key] =
          hasText(t, `sdk_customer_info_input__${f.key}_invalid`) ??
          t("app_field_invalid", { field: name });
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit(
      Object.fromEntries(fields.map((f) => [f.key, (v[f.key] ?? "").trim()])),
    );
  };

  const payLabel =
    method === PaymentType.CREDIT
      ? t("sdk_customer_info_btn__pay_with_credit_card")
      : method === PaymentType.BANK_TRANSFER
        ? t("sdk_customer_info_btn__pay_with_bank_transfer")
        : `${t("sdk_customer_info_btn__pay_with")} ${METHOD_META[method].label(t)}`;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {onBack ? <BackLink t={t} onPress={onBack} /> : null}
      <Text style={s.sectionTitle}>{t("sdk_initial_details_title")}</Text>
      {fields.map((f) => (
        <View key={f.key}>
          <Text style={s.label}>
            {t(`sdk_customer_info_input__${f.key}`)}
            {f.required ? (
              <Text style={s.required}>
                {" "}
                {t("sdk_customer_info__required_input_suffix")}
              </Text>
            ) : null}
          </Text>
          <Field
            icon={FIELD_ICON[f.key]}
            value={v[f.key] ?? ""}
            onChangeText={(x) => {
              setV((o) => ({ ...o, [f.key]: x }));
              if (errors[f.key]) setErrors(({ [f.key]: _, ...rest }) => rest);
            }}
            keyboardType={
              f.key === "phone"
                ? "phone-pad"
                : f.key === "email"
                  ? "email-address"
                  : f.key === "invoice_license_number"
                    ? "number-pad"
                    : "default"
            }
            autoCapitalize={f.key === "email" ? "none" : "words"}
            invalid={!!errors[f.key]}
          />
          {errors[f.key] ? (
            <Text style={s.fieldError}>{errors[f.key]}</Text>
          ) : null}
        </View>
      ))}
      <Pressable
        style={({ pressed }) => [s.primary, pressed && s.primaryPressed]}
        onPress={submit}
        accessibilityRole="button"
        accessibilityLabel={payLabel}
      >
        <Text style={s.primaryText}>{payLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

/**
 * The cancel-transaction screen: Grow's texts and red cross
 * (#Gr0W8-cancel-transaction), drawn in the sheet's own white with the
 * sheet's full-width buttons so long labels never wrap.
 */
function ConfirmCancel({
  t,
  onApprove,
  onDecline,
}: {
  t: Translate;
  onApprove: () => void;
  onDecline: () => void;
}) {
  return (
    <View style={s.cancelWrap}>
      <Icon name="close-circle-outline" size={64} color="#EB001B" />
      <Text style={s.cancelPopupTitle} accessibilityRole="header">
        {t("sdk_cancel_transaction_popup_title")}
      </Text>
      <Text style={s.cancelTitle}>{t("sdk_cancel_transaction_title")}</Text>
      <View style={s.cancelButtons}>
        <Pressable
          onPress={onApprove}
          accessibilityRole="button"
          style={({ pressed }) => [
            s.primary,
            s.cancelBtn,
            pressed && s.primaryPressed,
          ]}
        >
          <Text style={s.primaryText} numberOfLines={1}>
            {t("sdk_cancel_transaction_btn")}
          </Text>
        </Pressable>
        <Pressable
          onPress={onDecline}
          accessibilityRole="button"
          style={({ pressed }) => [
            s.dismissBtn,
            s.cancelBtn,
            pressed && s.primaryPressed,
          ]}
        >
          <Text style={s.dismissText} numberOfLines={1}>
            {t("sdk_dismiss_btn")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function BackLink({ t, onPress }: { t: Translate; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={s.backLink}
      hitSlop={8}
      accessibilityRole="button"
    >
      <Icon name="arrow-right" size={18} color="#2f6fed" />
      <Text style={s.secondaryText}>{t("app_back_to_methods")}</Text>
    </Pressable>
  );
}

// Step icons for the bank-transfer explainer: a phone outline with a pen, a
// bank, and a green check (our own drawings, in the style of Grow's sheet).
const PHONE = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="36" viewBox="0 0 32 36" fill="none">` +
  `<rect x="6" y="2" width="18" height="32" rx="3.5" stroke="#050533" stroke-width="1.6"/>` +
  `<path d="M12.5 30.5h5" stroke="#050533" stroke-width="1.6" stroke-linecap="round"/>` +
  inner +
  `</svg>`;
const STEP_ICONS = [
  // Pen writing on the screen.
  PHONE(
    `<path d="M13 21.5l1-3.6 8.6-8.6a1.8 1.8 0 0 1 2.6 2.6l-8.6 8.6-3.6 1z" fill="#fff" stroke="#050533" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M21 10.9l2.6 2.6" stroke="#050533" stroke-width="1.6"/>`,
  ),
  // A bank on the screen.
  PHONE(
    `<path d="M10.5 13.5L15 10.5l4.5 3z" stroke="#050533" stroke-width="1.4" stroke-linejoin="round"/>` +
      `<path d="M11.5 15v5M15 15v5M18.5 15v5M10 21.5h10" stroke="#050533" stroke-width="1.4" stroke-linecap="round"/>`,
  ),
  // Approved: a green check badge on the phone.
  PHONE(
    `<circle cx="23" cy="19" r="6.5" fill="#6dbf6f"/>` +
      `<path d="M20.3 19.1l1.9 1.9 3.6-3.7" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
  ),
];

/**
 * Grow's bank-transfer explainer (#Gr0W8-bank-transfer-explanation): three
 * steps, a note that the money moves only after approval, and "let's start".
 */
function BankIntro({
  t,
  onStart,
  onBack,
}: {
  t: Translate;
  onStart: () => void;
  onBack: () => void;
}) {
  const steps = [
    "sdk_bank_transfer_first_instruction",
    "sdk_bank_transfer_second_instruction",
    "sdk_bank_transfer_third_instruction",
  ];
  return (
    <ScrollView contentContainerStyle={s.bankIntro}>
      <BackLink t={t} onPress={onBack} />
      <Text style={s.bankIntroTitle} accessibilityRole="header">
        {t("sdk_bank_transer_how_to_pay_title")}
      </Text>
      <View style={s.bankIntroSteps}>
        {steps.map((key, i) => (
          <View key={key} style={s.bankIntroStep}>
            <SvgXml xml={STEP_ICONS[i]} width={32} height={36} />
            <View style={s.bankIntroBar} />
            <Text style={s.bankIntroNum}>{i + 1}</Text>
            <RichText style={s.bankIntroText} text={t(key)} />
          </View>
        ))}
      </View>
      <View style={s.bankIntroDivider} />
      <Text style={s.bankIntroNote}>
        {t("sdk_bank_transfer_money_pass_after_confirmation")}
      </Text>
      <Pressable
        onPress={onStart}
        accessibilityRole="button"
        style={({ pressed }) => [s.primary, pressed && s.primaryPressed]}
      >
        <Text style={s.primaryText}>
          {t("sdk_bank_transfer_lets_start_btn")}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

/** Grow's texts mark words with <b>; show those bold and drop other tags. */
function RichText({ text, style }: { text: string; style: any }) {
  const parts = text.split(/(<b>.*?<\/b>)/gi).filter(Boolean);
  return (
    <Text style={style}>
      {parts.map((p, i) => {
        const bold = /^<b>(.*)<\/b>$/i.exec(p);
        const plain = (bold ? bold[1] : p).replace(/<[^>]+>/g, "");
        return bold ? (
          <Text key={i} style={s.bold}>
            {plain}
          </Text>
        ) : (
          plain
        );
      })}
    </Text>
  );
}

function BankForm({
  info,
  wallet,
  t,
  onSubmit,
  onBack,
}: {
  info: GrowWalletInfo;
  wallet: GrowWallet | null;
  t: Translate;
  onSubmit: (f: {
    bank_code: string;
    branch_code: string;
    bank_account: string;
    account_owner_name: string;
  }) => void;
  onBack: () => void;
}) {
  const banks = useMemo(
    () =>
      Object.entries(info.bankList ?? {}).sort(
        ([, a], [, b]) => (a.sort_num ?? 0) - (b.sort_num ?? 0),
      ),
    [info.bankList],
  );
  const [bank, setBank] = useState<string | null>(null);
  const [bankQuery, setBankQuery] = useState("");
  const [branches, setBranches] = useState<
    { branch_code: string; branch_name: string }[]
  >([]);
  const [branch, setBranch] = useState<{
    branch_code: string;
    branch_name: string;
  } | null>(null);
  const [branchQuery, setBranchQuery] = useState("");
  const [account, setAccount] = useState("");
  // Not prefilled: the account holder may not be the buyer.
  const [owner, setOwner] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // While the keyboard is up, hide the texts above the search so the bank or
  // branch results get the room left above the keyboard.
  const [typing, setTyping] = useState(false);
  // Which field has the keyboard; decides what gives way above it.
  const [focus, setFocus] = useState<
    "bank" | "branch" | "account" | "owner" | null
  >(null);
  const focusProps = (f: "bank" | "branch" | "account" | "owner") => ({
    onFocus: () => setFocus(f),
    onBlur: () => setFocus((cur) => (cur === f ? null : cur)),
  });
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setTyping(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const pickBank = (code: string | null) => {
    setBank(code);
    setBranch(null);
    setBranches([]);
    setBranchQuery("");
    setError(null);
  };

  useEffect(() => {
    if (!bank || !wallet) return;
    let live = true;
    wallet
      .getBankBranches(bank)
      .then((b) => live && setBranches(b))
      .catch(() => live && setBranches([]));
    return () => {
      live = false;
    };
  }, [bank, wallet]);

  const selected = bank ? info.bankList?.[bank] : undefined;
  const q = bankQuery.trim();
  const shownBanks = q
    ? banks.filter(([code, b]) => b.title.includes(q) || code.startsWith(q))
    : banks;
  const bq = branchQuery.trim();
  const shownBranches = (
    bq
      ? branches.filter(
          (b) => b.branch_code.startsWith(bq) || b.branch_name.includes(bq),
        )
      : branches
  ).slice(0, 30);
  const ready =
    !!bank &&
    !!branch &&
    account.trim().length >= 4 &&
    owner.trim().length >= 2;

  const submit = async () => {
    if (!bank || !branch || !wallet) return;
    setError(null);
    setBusy(true);
    try {
      const v = await wallet.validateBankAccount({
        bank_code: bank,
        branch_code: branch.branch_code,
        bank_account: account.trim(),
      });
      if (!v.valid) {
        setError(v.message || t("app_account_invalid"));
        return;
      }
      onSubmit({
        bank_code: bank,
        branch_code: branch.branch_code,
        bank_account: account.trim(),
        account_owner_name: owner.trim(),
      });
    } catch (e: any) {
      setError(e?.message || t("sdk_error_message__general_fetch_error"));
    } finally {
      setBusy(false);
    }
  };

  // No scrolling of the form itself: the open bank or branch list takes the
  // room that is left and scrolls inside; the send button stays in view.
  const listOpen = !bank || !branch;
  // With the keyboard up, only the focused field and what it needs stay:
  // the bank and branch shrink to one line above it, the rest hides.
  const kb = typing ? focus : null;
  const compact = kb !== null && kb !== "bank" && !!selected;
  return (
    <View style={s.bankForm}>
      {kb ? null : <BackLink t={t} onPress={onBack} />}
      {/* The instructions until a bank is picked; after that the branch and
          account fields need the room. */}
      {bank || kb ? null : (
        <>
          <Text style={s.sectionTitle}>
            {t("sdk_bank_transfer_form_instructions_title")}
          </Text>
          <Text style={[s.muted, { marginTop: 0, marginBottom: 8 }]}>
            {t("sdk_bank_transfer_form_instructions_description")}
          </Text>
        </>
      )}

      {compact && selected ? (
        <Text style={s.bankSummary} numberOfLines={1}>
          {selected.title}
          {branch && kb !== "branch"
            ? ` · ${t("app_branch")} ${branch.branch_code}`
            : ""}
        </Text>
      ) : (
        <>
          <Text style={s.label}>{t("app_bank")}</Text>
          {selected && bank ? (
            <Pressable
              style={[s.method, s.methodOn]}
              onPress={() => pickBank(null)}
            >
              <BankLogo path={selected.icon_path} />
              <View style={s.methodBody}>
                <Text style={s.methodText}>{selected.title}</Text>
                <Text style={s.hint}>
                  {t("app_bank")} {bank}
                </Text>
              </View>
              <Text style={s.change}>{t("app_change")}</Text>
            </Pressable>
          ) : (
            <>
              <Field
                icon="search"
                value={bankQuery}
                onChangeText={setBankQuery}
                placeholder={t("app_search_bank")}
                {...focusProps("bank")}
              />
              <View style={[s.list, s.listFill]}>
                <ScrollView keyboardShouldPersistTaps="handled">
                  {shownBanks.map(([code, b]) => (
                    <Pressable
                      key={code}
                      style={({ pressed }) => [s.listRow, pressed && s.pressed]}
                      onPress={() => pickBank(code)}
                    >
                      <BankLogo path={b.icon_path} />
                      <Text
                        style={[s.methodText, { flex: 1 }]}
                        numberOfLines={1}
                      >
                        {b.title}
                      </Text>
                      <Text style={s.hint}>{code}</Text>
                    </Pressable>
                  ))}
                  {shownBanks.length === 0 && (
                    <Text style={[s.muted, { padding: 12 }]}>
                      {t("app_no_bank_match")}
                    </Text>
                  )}
                </ScrollView>
              </View>
            </>
          )}
        </>
      )}

      {bank && (
        <>
          {/* Branch: hidden while typing the account details (it is in the
              summary line). */}
          {compact && kb !== "branch" ? null : (
            <>
              <Text style={s.label}>{t("app_branch")}</Text>
              {branch ? (
                <Pressable
                  style={[s.method, s.methodOn]}
                  onPress={() => setBranch(null)}
                >
                  <View style={[s.methodBody, { marginLeft: 0 }]}>
                    <Text style={s.methodText}>
                      {branch.branch_code} · {branch.branch_name}
                    </Text>
                  </View>
                  <Text style={s.change}>{t("app_change")}</Text>
                </Pressable>
              ) : (
                <>
                  <Field
                    icon="pin"
                    value={branchQuery}
                    onChangeText={setBranchQuery}
                    placeholder={t("app_search_branch")}
                    {...focusProps("branch")}
                  />
                  <View style={[s.list, s.listFill]}>
                    <ScrollView keyboardShouldPersistTaps="handled">
                      {branches.length === 0 && (
                        <View style={{ padding: 14, alignItems: "center" }}>
                          <Spinner size={24} />
                        </View>
                      )}
                      {shownBranches.map((b) => (
                        <Pressable
                          key={b.branch_code}
                          style={({ pressed }) => [
                            s.listRow,
                            pressed && s.pressed,
                          ]}
                          onPress={() => setBranch(b)}
                        >
                          <Text style={[s.methodText, { width: 52 }]}>
                            {b.branch_code}
                          </Text>
                          <Text
                            style={[s.hint, { flex: 1, marginTop: 0 }]}
                            numberOfLines={1}
                          >
                            {b.branch_name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  </View>
                </>
              )}
            </>
          )}

          {/* Account details: hidden while searching a branch, so the
              branch results get the room above the keyboard. */}
          {kb === "branch" ? null : (
            <>
              <Text style={s.label}>{t("app_account_number")}</Text>
              <Field
                icon="hash"
                value={account}
                onChangeText={(x) => setAccount(x.replace(/\D/g, ""))}
                keyboardType="number-pad"
                {...focusProps("account")}
              />
              <Text style={s.label}>{t("app_account_owner")}</Text>
              <Field
                icon="user"
                value={owner}
                onChangeText={setOwner}
                autoComplete="name"
                {...focusProps("owner")}
              />
            </>
          )}
        </>
      )}

      {listOpen ? null : <View style={{ flex: 1 }} />}
      {error ? (
        <View style={s.errorBox}>
          <Icon name="alert" size={18} color="#b42318" />
          <Text style={s.errorText}>{error}</Text>
        </View>
      ) : null}

      <Pressable
        style={[
          s.primary,
          s.primaryRow,
          s.bankPay,
          (!ready || busy) && { opacity: 0.4 },
        ]}
        disabled={!ready || busy}
        onPress={submit}
      >
        {busy ? (
          <Spinner size={20} color="#ffffff" track="rgba(255,255,255,0.3)" />
        ) : (
          <Icon name="transfer" size={20} color="#fff" />
        )}
        <Text style={s.primaryText}>
          {t("sdk_bank_transfer_form_request_btn")}
        </Text>
      </Pressable>
    </View>
  );
}

function BankLogo({ path }: { path?: string }) {
  const uri =
    path && /\.(png|jpe?g|webp)(\?|$)/i.test(path)
      ? `https:${path.replace(/^https?:/, "")}`
      : null;
  return uri ? (
    <Image source={{ uri }} style={s.bankLogo} />
  ) : (
    <IconBadge icon="bank" color="#050533" size={16} />
  );
}

// Text field with a leading icon.
function Field({
  icon,
  invalid,
  ...props
}: { icon: IconName; invalid?: boolean } & React.ComponentProps<
  typeof TextInput
>) {
  return (
    <View style={[s.field, invalid && s.fieldInvalid]}>
      <Icon name={icon} size={18} color={invalid ? "#b42318" : "#9aa1b0"} />
      <TextInput
        placeholderTextColor="#9aa1b0"
        {...props}
        style={s.fieldInput}
      />
    </View>
  );
}

// Brand colours and layout follow Grow's web wallet (w.css): 50 px buttons,
// two per row, bank transfer across the full width.
const BRAND: Record<
  PaymentTypeId,
  {
    bg: string;
    fg: string;
    border?: string;
    logo?: keyof GrowButtonLogos;
    logoSize?: [number, number];
  }
> = {
  1: {
    bg: "#ffffff",
    fg: "#050533",
    border: "#e3e6ec",
    logo: "credit",
    logoSize: [87, 22],
  },
  6: { bg: "#00353b", fg: "#ffffff", logo: "bit", logoSize: [44, 26] },
  5: { bg: "#009cec", fg: "#ffffff", logo: "paybox", logoSize: [92, 26] },
  15: { bg: "#050533", fg: "#ffffff" },
  // Fallback when Google's own button (native PayButton) is not in the build.
  14: { bg: "#000000", fg: "#ffffff" },
};

// The order of the buttons in Grow's own sheet (w.html).
const METHOD_ORDER: PaymentTypeId[] = [
  PaymentType.CREDIT,
  PaymentType.GOOGLE_PAY,
  PaymentType.BIT,
  PaymentType.PAYBOX,
  PaymentType.BANK_TRANSFER,
];

// allowedPaymentMethods for Google's button, when Google Pay is offered.
function googlePayMethodsJson(
  methods: PaymentTypeId[],
  wallet: GrowWallet | null,
): string | undefined {
  if (!wallet || !methods.includes(PaymentType.GOOGLE_PAY)) return undefined;
  try {
    const req = wallet.googlePayConfig().isReadyToPayRequest as {
      allowedPaymentMethods?: unknown[];
    };
    return JSON.stringify(req.allowedPaymentMethods ?? []);
  } catch {
    return undefined;
  }
}

// ---------- loading ----------

/** Fades its children's opacity in and out while mounted; still with Reduce Motion. */
function Pulse({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.ComponentProps<typeof View>["style"];
}) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!live || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(v, {
              toValue: 0.45,
              duration: 700,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(v, {
              toValue: 1,
              duration: 700,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
        );
        loop.start();
      });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [v]);
  return (
    <Animated.View style={[style, { opacity: v }]}>{children}</Animated.View>
  );
}

/** The methods screen's shape while Grow's page data loads. */
function MethodsSkeleton({ label }: { label: string }) {
  return (
    <Pulse>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
      >
        <View style={[s.bone, s.skelTitle]} />
        <View style={[s.bone, s.skelRow]} />
        <View style={s.grid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[s.bone, s.skelBtn]} />
          ))}
        </View>
      </View>
    </Pulse>
  );
}

/** Brand-coloured spinner, the same on iOS and Android. */
function Spinner({
  size = 32,
  color = "#050533",
  track = "#e3e6ec",
}: {
  size?: number;
  color?: string;
  track?: string;
}) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(turn, {
        toValue: 1,
        duration: 800,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [turn]);
  const w = Math.max(2, Math.round(size / 10));
  const r = (size - w) / 2;
  const c = size / 2;
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${track}" stroke-width="${w}"/><path d="M${c} ${w / 2} A${r} ${r} 0 0 1 ${size - w / 2} ${c}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/></svg>`;
  return (
    <Animated.View
      accessibilityRole="progressbar"
      style={{
        width: size,
        height: size,
        transform: [
          {
            rotate: turn.interpolate({
              inputRange: [0, 1],
              outputRange: ["0deg", "360deg"],
            }),
          },
        ],
      }}
    >
      <SvgXml xml={xml} width={size} height={size} />
    </Animated.View>
  );
}

/** Fades content in when it replaces a loader. */
function FadeIn({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [v]);
  return (
    <Animated.View style={{ flex: 1, opacity: v }}>{children}</Animated.View>
  );
}

function PaymentButtons({
  methods,
  googlePayMethods,
  logos,
  t,
  onChoose,
}: {
  methods: PaymentTypeId[];
  googlePayMethods?: string;
  logos: GrowButtonLogos;
  t: Translate;
  onChoose: (m: PaymentTypeId) => void;
}) {
  // Grow's sheet order, then two per row on every device; an odd last
  // method takes the whole row. 4 → 2+2, 3 → 2+1, 5 → 2+2+1, 2 → 2, 1 → 1.
  const ordered = [...methods].sort(
    (a, b) => METHOD_ORDER.indexOf(a) - METHOD_ORDER.indexOf(b),
  );
  return (
    <View style={s.grid}>
      {ordered.map((m, i) => {
        const full = ordered.length % 2 === 1 && i === ordered.length - 1;
        return (
          <PaymentButton
            key={m}
            type={m}
            googlePayMethods={googlePayMethods}
            logos={logos}
            t={t}
            full={full}
            onPress={() => onChoose(m)}
          />
        );
      })}
    </View>
  );
}

function PaymentButton({
  type,
  googlePayMethods,
  logos,
  t,
  full,
  onPress,
}: {
  type: PaymentTypeId;
  googlePayMethods?: string;
  logos: GrowButtonLogos;
  t: Translate;
  full: boolean;
  onPress: () => void;
}) {
  const b = BRAND[type];
  const meta = METHOD_META[type];
  // Google Pay: Google's own button, as Grow's web SDK uses. The drawn button
  // below is the fallback when the native view isn't available.
  const GooglePayButton =
    type === PaymentType.GOOGLE_PAY && googlePayMethods
      ? googlePayButtonView()
      : null;
  if (GooglePayButton && googlePayMethods)
    return (
      <View style={[s.gpayBtn, { width: full ? "100%" : "48.5%" }]}>
        <GooglePayButton
          style={StyleSheet.absoluteFill}
          allowedPaymentMethods={googlePayMethods}
          radius={10}
          onPress={onPress}
        />
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t("sdk_customer_info_btn__pay_with")} ${meta.label(t)}`}
      style={({ pressed }) => [
        s.payBtn,
        {
          backgroundColor: b.bg,
          borderColor: b.border ?? b.bg,
          width: full ? "100%" : "48.5%",
        },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
      ]}
    >
      <BrandContent type={type} logos={logos} t={t} />
    </Pressable>
  );
}

function BrandContent({
  type,
  logos,
  t,
}: {
  type: PaymentTypeId;
  logos: GrowButtonLogos;
  t: Translate;
}) {
  const b = BRAND[type];
  const meta = METHOD_META[type];
  const xml = b.logo ? logos[b.logo] : undefined;
  if (xml && b.logoSize)
    return <SvgXml xml={xml} width={b.logoSize[0]} height={b.logoSize[1]} />;
  return (
    <View style={[s.row, s.payBtnRow]}>
      <Icon name={meta.icon} size={20} color={b.fg} />
      <Text style={[s.payBtnText, { color: b.fg }]}>{meta.label(t)}</Text>
    </View>
  );
}

// Small brand tile for the waiting screen.
function BrandMark({
  type,
  logos,
  t,
}: {
  type: PaymentTypeId;
  logos: GrowButtonLogos;
  t: Translate;
}) {
  const b = BRAND[type];
  return (
    <View
      style={[
        s.brandMark,
        { backgroundColor: b.bg, borderColor: b.border ?? b.bg },
      ]}
    >
      {type === PaymentType.BANK_TRANSFER ? (
        <Icon name="bank" size={30} color={b.fg} />
      ) : (
        <BrandContent type={type} logos={logos} t={t} />
      )}
    </View>
  );
}

// Sheet height as a share of the window; the bank form uses the taller one.
const SHEET_SHARE = 0.65;
const SHEET_SHARE_TALL = 0.9;

const s = StyleSheet.create({
  backdrop: { backgroundColor: "rgba(15,20,32,0.45)" },
  sheetHost: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingBottom: 28,
    paddingTop: 8,
    // Fixed height comes from SHEET_SHARE; shrink only when the keyboard leaves less room.
    maxHeight: "100%",
  },
  // Hebrew UI: lay out right-to-left inside the sheet, whatever the app's direction.
  // Inside it textAlign 'left' means "start" (= right); 'right' would flip to the left edge.
  // react-native-web has no `direction` style (it would log an error); the web
  // preview keeps its left-to-right layout.
  rtl: Platform.OS === "web" ? {} : { direction: "rtl" },
  required: { color: "#9aa1b0", fontWeight: "400" },
  fieldInvalid: { borderColor: "#f04438" },
  fieldError: {
    color: "#b42318",
    fontSize: 13,
    marginTop: 4,
    textAlign: "left",
    writingDirection: "rtl",
  },
  detailsPay: { width: "100%", marginTop: 22 },
  steps: { alignSelf: "stretch", gap: 10, marginTop: 6 },
  // Bank-transfer explainer (Grow's #Gr0W8-bank-transfer-explanation).
  bankIntro: { paddingBottom: 12 },
  bankIntroTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#050533",
    textAlign: "left",
    writingDirection: "rtl",
    marginTop: 10,
    marginBottom: 18,
  },
  bankIntroSteps: { gap: 20 },
  bankIntroStep: { flexDirection: "row", alignItems: "center", gap: 12 },
  bankIntroBar: { width: 1, height: 28, backgroundColor: "#d9dce3" },
  bankIntroNum: {
    width: 18,
    fontSize: 20,
    fontWeight: "700",
    color: "#050533",
    textAlign: "center",
  },
  bankIntroText: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    color: "#1c2230",
    textAlign: "left",
    writingDirection: "rtl",
  },
  bold: { fontWeight: "700" },
  bankIntroDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#d9dce3",
    marginTop: 22,
    marginBottom: 16,
  },
  bankIntroNote: {
    fontSize: 15,
    color: "#706a70",
    textAlign: "center",
  },
  stepRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#050533",
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  stepText: {
    flex: 1,
    fontSize: 15,
    color: "#1c2230",
    textAlign: "left",
    writingDirection: "rtl",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#d9dde5",
    marginBottom: 8,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: {
    fontSize: 24,
    fontWeight: "500",
    color: "#111111",
    textAlign: "left",
    writingDirection: "rtl",
  },
  shekel: { fontSize: 16 },
  sumLabel: {
    fontSize: 16,
    color: "#706a70",
    textAlign: "left",
    writingDirection: "rtl",
    marginBottom: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#e3e6ec",
    marginVertical: 12,
    marginHorizontal: -18,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1c2230",
    marginBottom: 12,
    textAlign: "left",
    writingDirection: "rtl",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  payBtn: {
    height: 54,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#3c4043",
    shadowOpacity: 0.18,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  payBtnText: { fontSize: 17, fontWeight: "700" },
  payBtnRow: { gap: 16 },
  gpayBtn: { height: 54 },
  brandMark: {
    width: 132,
    height: 64,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: "#f7f8fb",
    borderRadius: 14,
    padding: 14,
    marginTop: 20,
    gap: 10,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4a5263",
    textAlign: "left",
    writingDirection: "rtl",
  },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e3e6ec",
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  fieldInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
    color: "#1c2230",
    textAlign: "right" /* TextInput is not mirrored by direction: rtl */,
  },
  bankForm: { flex: 1 },
  bankSummary: {
    fontSize: 15,
    fontWeight: "600",
    color: "#050533",
    textAlign: "left",
    writingDirection: "rtl",
    marginTop: 4,
  },
  // An open bank/branch list fills the form's free height and scrolls inside.
  listFill: { flex: 1, maxHeight: undefined, minHeight: 96 },
  list: {
    maxHeight: 220,
    borderWidth: 1,
    borderColor: "#e3e6ec",
    borderRadius: 10,
    marginTop: 8,
    overflow: "hidden",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#eef0f4",
  },
  change: { color: "#2f6fed", fontWeight: "600", fontSize: 14 },
  backLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 10,
  },
  errorBox: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    backgroundColor: "#fef3f2",
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
  },
  errorText: { color: "#b42318", flex: 1, fontSize: 14 },
  bankPay: { backgroundColor: "#050533" },
  timerPillLow: { backgroundColor: "#fff4ed" },
  timer: { fontSize: 13, color: "#6b7385", fontVariant: ["tabular-nums"] },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#f1f3f7",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#f1f3f7",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: { alignItems: "center", justifyContent: "center" },
  methodBody: { flex: 1, marginHorizontal: 12 },
  hint: {
    color: "#6b7385",
    fontSize: 12,
    marginTop: 2,
    textAlign: "left",
    writingDirection: "rtl",
  },
  body: { flex: 1 },
  bone: { backgroundColor: "#eceef2", borderRadius: 8 },
  skelSum: { gap: 10, alignItems: "flex-start" },
  skelTitle: {
    width: "42%",
    height: 20,
    marginTop: 2,
    marginBottom: 14,
    alignSelf: "flex-start",
  },
  skelRow: { height: 60, marginBottom: 14 },
  skelBtn: { width: "48.5%", height: 54, borderRadius: 10 },
  paymentsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f6f7f9",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 14,
  },
  paymentsTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#050533",
    textAlign: "left",
    writingDirection: "rtl",
  },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 96,
    height: 40,
    paddingHorizontal: 12,
    justifyContent: "space-between",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#d5d8e0",
    borderRadius: 6,
  },
  selectText: { fontSize: 17, color: "#050533", writingDirection: "rtl" },
  fixedPayments: {
    fontSize: 17,
    fontWeight: "600",
    color: "#050533",
    writingDirection: "rtl",
  },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,20,32,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  pickerCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingVertical: 12,
  },
  pickerTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#050533",
    paddingHorizontal: 18,
    paddingBottom: 8,
    textAlign: "left",
    writingDirection: "rtl",
  },
  pickerList: { maxHeight: 360 },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    height: 48,
  },
  pickerOptionOn: { backgroundColor: "#f0f1f8" },
  pickerOptionText: {
    fontSize: 17,
    color: "#1f2433",
    textAlign: "left",
    writingDirection: "rtl",
  },
  pickerOptionTextOn: { fontWeight: "700", color: "#050533" },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#eef0fb",
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  noteText: {
    flex: 1,
    color: "#050533",
    fontSize: 14,
    textAlign: "left",
    writingDirection: "rtl",
  },
  cardPayments: {
    marginTop: 10,
    fontSize: 15,
    color: "#050533",
    fontWeight: "600",
    textAlign: "left",
    writingDirection: "rtl",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#eef0f4",
  },
  footerText: {
    color: "#9aa1b0",
    fontSize: 12,
    textAlign: "left",
    writingDirection: "rtl",
  },
  bankLogo: { width: 32, height: 32, borderRadius: 8, resizeMode: "contain" },
  waitTitleInline: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1c2230",
    flexShrink: 1,
    textAlign: "center",
  },
  primaryRow: { flexDirection: "row", justifyContent: "center", gap: 8 },
  muted: {
    color: "#6b7385",
    fontSize: 13,
    marginTop: 4,
    textAlign: "left",
    writingDirection: "rtl",
  },
  label: {
    color: "#4a5263",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 14,
    marginBottom: 6,
    textAlign: "left",
    writingDirection: "rtl",
  },
  input: {
    borderWidth: 1,
    borderColor: "#e3e6ec",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#e3e6ec",
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: 6,
  },
  chipOn: { backgroundColor: "#050533", borderColor: "#050533" },
  chipText: { color: "#1c2230" },
  chipTextOn: { color: "#fff" },
  method: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e3e6ec",
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  methodOn: { borderColor: "#2f6fed", backgroundColor: "#f1f5ff" },
  pressed: { backgroundColor: "#f4f6fa" },
  methodText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1c2230",
    textAlign: "left",
    writingDirection: "rtl",
  },
  chev: { fontSize: 22, color: "#9aa1b0" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
    gap: 8,
  },
  qr: { width: 200, height: 200 },
  waitTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#1c2230",
    textAlign: "center",
    marginTop: 8,
  },
  resultIcon: { fontSize: 48, fontWeight: "700" },
  // Grow's main button (.Gr0W8-confirm-btn): navy, white 18px text, radius 6.
  primary: {
    backgroundColor: "#050533",
    borderRadius: 6,
    height: 50,
    paddingHorizontal: 18,
    marginTop: 18,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryPressed: { opacity: 0.85 },
  primaryText: { color: "#fff", fontWeight: "400", fontSize: 18 },
  // Cancel-transaction screen: the sheet's white, centred, full-width buttons.
  cancelWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 24,
  },
  cancelPopupTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#050533",
    textAlign: "center",
    marginTop: 14,
  },
  cancelTitle: {
    fontSize: 17,
    lineHeight: 24,
    color: "#706a70",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 28,
  },
  cancelButtons: { alignSelf: "stretch", gap: 12 },
  cancelBtn: { height: 50, marginTop: 0, alignSelf: "stretch" },
  dismissBtn: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#050533",
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  dismissText: { color: "#050533", fontWeight: "400", fontSize: 18 },
  secondary: {
    paddingVertical: 12,
    alignItems: "center",
    alignSelf: "stretch",
  },
  secondaryText: { color: "#2f6fed", fontSize: 15 },
  webviewWrap: { flex: 1, marginTop: 10, borderRadius: 12, overflow: "hidden" },
  webviewLoader: { alignItems: "center", justifyContent: "center" },
  webview: { flex: 1, backgroundColor: "transparent" },
});
