// grow-headless.js
// A DOM-free client for the Grow (Meshulam) wallet, rebuilt from what the
// official web SDK runtime (cdn.meshulam.co.il/sdk, v1.4.x) does on the wire.
//
// Uses only fetch, strings and timers, so the same file runs in a
// browser and in React Native. It does NOT render anything: your UI (a native
// modal) calls these methods and listens to the same events as growPayment.
//
// Covers: credit card (hosted form URL), Bit, bank transfer, PayBox, and
// Google Pay (the app shows Google's sheet natively and passes the result in).
// Apple Pay is left out.
//
// WARNING: these are Grow's undocumented client endpoints (/api/light/web/1.0).
// They can change whenever Grow ships a new SDK version.

const CDN = 'https://cdn.meshulam.co.il/sdk';
// Wallet API base per environment, over Grow's params.json default target.
const DEFAULT_API_BASE = {
  SANDBOX: 'https://sandbox.meshulam.co.il/api/light/web/1.0',
  PRODUCTION: 'https://secure.meshulam.co.il/api/light/web/1.0',
};
// Grow's CDN names its sandbox runtime "dev" (api-versions.json, sdk/dev/...).
const CDN_KEY = { SANDBOX: 'dev', PRODUCTION: 'production' };

// Grow's runtime files (version list, params.json, button art) are the same
// for every payment in an environment: fetched once and shared by all wallets
// that use the same fetch. Keyed by fetch so tests with their own mock stay apart.
const defaultFetch = (...a) => fetch(...a);
const runtimeCache = new WeakMap(); // fetch -> { [environment]: { root, params, logos } }
function sharedCache(fetchImpl, environment) {
  let byEnv = runtimeCache.get(fetchImpl);
  if (!byEnv) runtimeCache.set(fetchImpl, (byEnv = {}));
  return (byEnv[environment] ??= {});
}
// Caches a promise; a failure is not kept, so the next call tries again.
function once(cache, key, make) {
  if (!cache[key]) {
    cache[key] = make();
    cache[key].catch(() => { delete cache[key]; });
  }
  return cache[key];
}

export const PaymentType = { CREDIT: 1, PAYBOX: 5, BIT: 6, GOOGLE_PAY: 14, BANK_TRANSFER: 15 };
export const ChargeType = { DIRECT_DEBIT: 1, ONE_PAYMENT: 2, PAYMENTS: 4 };
export const PaymentMethodName = {
  [PaymentType.CREDIT]: 'credit',
  [PaymentType.PAYBOX]: 'paybox',
  [PaymentType.BIT]: 'bit',
  [PaymentType.GOOGLE_PAY]: 'google_pay',
  [PaymentType.BANK_TRANSFER]: 'bank_transfer',
};
const SUPPORTED = Object.values(PaymentType);

// Error ids the runtime treats as "already paid, keep polling".
const ERR_BIT_ALREADY_DONE = 275;
const ERR_PAYBOX_ALREADY_DONE = 590;
const ERR_BANK_ALREADY_DONE = 1613;

/**
 * @param {object} opts
 * @param {'SANDBOX'|'PRODUCTION'} [opts.environment]
 * @param {'web'|'iphone'|'android'} [opts.platform]  'web' = QR flows, mobile = app deep links
 * @param {string} [opts.origin]   host sent as `origin` / `parent_domain`
 * @param {object} [opts.events]   onSuccess, onFailure, onError, onTimeout,
 *                                 onWalletChange, onPaymentStart, onPaymentCancel, onTick
 * @param {(msg:string, data?:any)=>void} [opts.log]
 * @param {typeof fetch} [opts.fetch]  inject a fetch (e.g. a mock Grow for testing)
 * @param {number} [opts.timeoutMs]  per-request timeout (default 20 s)
 * @param {string} [opts.returnUrl]  your app's URL (e.g. myapp://grow-return). Bit
 *                                    opens it after the customer approves,
 *                                    instead of Grow's web finish page.
 * @param {boolean} [opts.googlePay]  list Google Pay when Grow offers it (the app
 *                                    can show Google's sheet; default false)
 */
export function createGrowWallet({
  environment = 'SANDBOX',
  platform = 'web',
  origin = 'localhost',
  events = {},
  log = () => {},
  fetch: fetchImpl = defaultFetch,
  timeoutMs = 20000,
  googlePay = false,
  returnUrl = '',
  // Base URL of Grow's wallet API (drawWalletPageData, doPayment, ...).
  // Defaults: SANDBOX https://sandbox.meshulam.co.il/api/light/web/1.0,
  // PRODUCTION https://secure.meshulam.co.il/api/light/web/1.0. PayBox and the
  // other targets come from Grow's params.json.
  apiBaseUrl = '',
} = {}) {
  let api = null;          // { default:{url}, paybox:{url,headers}, payboxPhp:{url} }
  let draw = null;         // drawWalletPageData response .data
  let base = null;         // do_payment_base_requestArr (the doPayment body)
  let baseSnapshot = null; // base as Grow created it, to diff on mobile
  let secondsLeft = 0;
  let countdown = null;
  let poll = null;         // { timer, abort, kind }
  let active = null;       // { kind, id }
  let payboxData = null;   // StartPayBoxProcess response (mobile)
  let expired = false;     // the session's seconds_left ran out
  let linkCtl = null;      // aborts the wait for a bank-transfer deep link
  let cancelMessage = '';  // Grow's reason when it refused the last cancel

  const emit = (name, payload) => {
    log(`event ${name}`, payload);
    try { events[name]?.(payload); } catch (e) { console.error(e); }
  };

  // Grow's own UI text (drawWalletPageData.translationsArr), with a fallback.
  const tr = (key, fallback) => draw?.translationsArr?.[key] || fallback;

  // Same payload as the web SDK (Ne/Re in its runtime): { status: 0, message },
  // the message taken from err.message, then data.message, then a plain string,
  // then Grow's translated fallback. `raw` is ours: the response, for logging.
  const fail = (name, r) => emit(name, {
    status: 0,
    message: r?.err?.message
      || r?.data?.message
      || r?.message
      || (typeof r === 'string' && r)
      || (name === 'onFailure'
        ? tr('sdk_error_message__payment_has_failed', 'שגיאת שרת')
        : tr('sdk_error_message__general_fetch_error', 'שגיאת שרת')),
    raw: r,
  });

  async function post(url, body, headers = {}, signal) {
    log(`POST ${url}`, body);
    // Time out hung requests so a cancel or close never waits forever.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    const onAbort = () => ctl.abort();
    signal?.addEventListener?.('abort', onAbort);
    if (signal?.aborted) ctl.abort();
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', ...headers },
        body: encodeForm(clean(body)),
        signal: ctl.signal,
        // Like the web SDK (cross-origin fetch from a page): no cookies. React
        // Native sends stored cookies by default, and Grow can block a session on them.
        credentials: 'omit',
      });
      const json = await res.json();
      log(`<- ${url.split('/').pop()}`, json);
      return json;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.('abort', onAbort);
    }
  }

  let runtimeRoot = null;
  async function getRuntimeRoot() {
    if (runtimeRoot) return runtimeRoot;
    const env = CDN_KEY[environment];
    if (!env) throw new Error(`Unknown environment ${environment}: use SANDBOX or PRODUCTION`);
    runtimeRoot = await once(sharedCache(fetchImpl, environment), 'root', async () => {
      const versions = await (await fetchImpl(`${CDN}/api-versions.json`)).json();
      const v = versions?.['1']?.[env];
      if (!v) throw new Error(`No Grow SDK version for env ${environment}`);
      return environment === 'PRODUCTION' ? `${CDN}/${v}` : `${CDN}/${env}/${v}`;
    });
    return runtimeRoot;
  }

  async function loadParams() {
    if (api) return api;
    const root = await getRuntimeRoot();
    const v = root.split('/').pop();
    const params = await once(sharedCache(fetchImpl, environment), 'params', async () =>
      (await fetchImpl(`${root}/config/params.json`)).json());
    api = { ...params.api.baseUrls };
    const base = apiBaseUrl || DEFAULT_API_BASE[environment];
    if (base) api.default = { ...api.default, url: base.replace(/\/+$/, '') };
    log(`runtime ${v} params loaded`, api);
    return api;
  }

  const url = (target, path) => `${api[target].url}/${path}`;

  // ---------- wallet lifecycle ----------

  /** Same role as growPayment.renderPaymentOptions(authCode). */
  /**
   * Fetches Grow's runtime files ahead of the first payment (params and
   * button art), so open() goes straight to the page data. Never throws.
   */
  async function preload() {
    const [, logos] = await Promise.allSettled([loadParams(), getButtonLogos()]);
    return logos.status === 'fulfilled' ? logos.value : {};
  }

  /**
   * opts.onPageData(info) runs as soon as the page data is in, alongside the
   * PayBox start, e.g. for Google's isReadyToPay; open() waits for both.
   */
  async function open(authCode, opts = {}) {
    stopAll();
    await loadParams();
    emit('onWalletChange', 'open');

    const res = await post(url('default', 'drawWalletPageData'), {
      page_hash: authCode, platform, origin,
    });
    if (Number(res.status) === 0) {
      fail('onFailure', res);
      emit('onWalletChange', 'close');
      throw toError(res);
    }
    draw = res.data;
    base = { ...draw.do_payment_base_requestArr, platform };
    baseSnapshot = { ...base };
    draw.transaction_typesArr = (draw.transaction_typesArr || []).map(Number);

    // On mobile the runtime opens the PayBox transaction up front.
    const startPayBox = async () => {
      if (platform === 'web' || !draw.transaction_typesArr.includes(PaymentType.PAYBOX)) return;
      try {
        const r = await post(url('paybox', 'StartPayBoxProcess'),
          { pageHash: authCode, platform }, api.paybox.headers || {});
        if (Number(r.status) === 0) dropMethod(PaymentType.PAYBOX);
        else payboxData = r.data;
      } catch (e) {
        log('StartPayBoxProcess failed', String(e));
        dropMethod(PaymentType.PAYBOX);
      }
    };
    const pageData = async () => {
      try {
        await opts.onPageData?.(describe());
      } catch (e) {
        log('onPageData failed', String(e));
      }
    };
    await Promise.all([startPayBox(), pageData()]);

    startCountdown(Number(draw.seconds_left));
    return describe();
  }

  function describe() {
    return {
      methods: draw.transaction_typesArr.filter((t) => SUPPORTED.includes(t)
        && (t !== PaymentType.GOOGLE_PAY || (googlePay && Boolean(draw.googlePayData)))),
      sum: draw.sum,
      businessName: base.business_name,
      customer: pick(base, ['full_name', 'phone', 'email', 'invoice_name', 'invoice_license_number']),
      displayFields: draw.display_fields,
      extraDisplayFields: draw.extra_display_fields,
      paymentNumOptions: draw.paymentNumArr,
      showPaymentsSelect: Boolean(base.show_payments_select),
      translations: draw.translationsArr || {},
      // Fixed by the merchant in createPaymentProcess ("3"), or "" when the customer may choose.
      paymentNum: draw.payment_num,
      // Number of payments the base request starts with (1 unless fixed).
      basePaymentNum: Number(base.payment_num) || 1,
      isDirectDebit: Number(base.type_id) === ChargeType.DIRECT_DEBIT,
      bankList: draw.bank_list,
      secondsLeft,
      raw: draw,
    };
  }

  /**
   * Customer fields Grow wants for a payment method, from display_fields
   * (each entry lists the transaction types it applies to). Empty = Grow
   * already has what it needs: go straight to payment, as its web SDK does.
   * Returns [{ id, key, required, value }].
   */
  function displayFieldsFor(type) {
    const out = [];
    for (const f of Object.values(draw?.display_fields || {})) {
      if (!f || !Array.isArray(f.forTransactionType)) continue;
      if (!f.forTransactionType.map(Number).includes(Number(type))) continue;
      const key = FIELD_KEYS[Number(f.id)];
      if (!key) continue;
      out.push({ id: Number(f.id), key, required: Number(f.required) === 1, value: base[key] ?? '' });
    }
    return out;
  }

  function close() {
    stopAll();
    emit('onWalletChange', 'close');
  }

  /** Fields the user typed in your modal: full_name, phone, email, payment_num, ... */
  function setFields(fields) {
    Object.assign(base, fields);
  }

  function startCountdown(sec) {
    secondsLeft = sec;
    expired = false;
    clearInterval(countdown);
    // Already expired when the wallet opens: time out straight away (after
    // open() has returned, so the caller sees the timeout last).
    if (!(secondsLeft > 0)) { countdown = null; setTimeout(timeUp, 0); return; }
    countdown = setInterval(() => {
      secondsLeft -= 1;
      events.onTick?.(secondsLeft);
      if (secondsLeft <= 0) timeUp();
    }, 1000);
  }

  // As Grow's SDK (ce() in its runtime): the session times out only while no
  // payment is under way. A payment in progress (Bit/PayBox app open, bank
  // transfer pending, card form open) keeps its status checks and can still
  // succeed; if it is cancelled after the time ran out, the timeout fires then.
  function timeUp() {
    clearInterval(countdown);
    countdown = null;
    expired = true;
    if (active) return;
    stopAll();
    emit('onTimeout', { status: 0, message: tr('sdk_timeout_error__handle_message', 'Payment session expired') });
  }

  // For cancel: let a status check that is already in flight finish (Grow
  // rejects a cancel sent mid-check with error 276), then stop polling.
  async function haltPolling() {
    const p = poll;
    if (!p) return;
    poll = null;
    clearTimeout(p.timer);
    if (p.inFlight) await Promise.race([p.inFlight.catch(() => {}), sleep(5000)]);
    p.abort.abort();
  }

  function stopPolling() {
    if (poll) { clearTimeout(poll.timer); poll.abort?.abort(); }
    poll = null;
  }
  function stopLinkWait() {
    linkCtl?.abort();
    linkCtl = null;
  }
  function stopAll() {
    stopPolling();
    stopLinkWait();
    clearInterval(countdown);
    active = null;
  }

  function startPolling(kind, fn, intervalSec) {
    stopPolling();
    const ctl = new AbortController();
    poll = { kind, abort: ctl, timer: null };
    const tick = async () => {
      if (!poll || poll.abort !== ctl) return;
      let again = false;
      const run = fn(ctl.signal);
      if (poll && poll.abort === ctl) poll.inFlight = run;
      try { again = await run; }
      catch (e) {
        // Our own abort (pause/cancel). Check the signal, not e.name: React
        // Native throws "Fetch request has been canceled", not an AbortError.
        if (ctl.signal.aborted || e?.name === 'AbortError') return;
        fail('onError', String(e));
        return;
      }
      if (again && poll && poll.abort === ctl) poll.timer = setTimeout(tick, intervalSec * 1000);
    };
    poll.timer = setTimeout(tick, 100);
  }

  /** Call on app foreground / document visible to resume a paused poll. */
  function resume() {
    if (active) restartPolling();
  }
  /** Call on app background to stop in-flight polling (runtime does this). */
  function pause() {
    stopPolling();
  }
  let restartPolling = () => {};

  // On mobile, Bit/PayBox links were created with Grow's copy of the customer
  // fields; send any the user changed before opening the app.
  async function saveChangedFields() {
    const changed = Object.keys(base).filter((k) => String(base[k] ?? '') !== String(baseSnapshot[k] ?? ''));
    if (!changed.length) return;
    const r = await post(url('default', 'saveFieldsOnInitialPayment'),
      { ...pick(base, changed), page_hash: base.page_hash });
    if (Number(r.status) === 0) throw toError(r);
    baseSnapshot = { ...base };
  }

  const params = () => draw.parameters || {};

  // ---------- credit card ----------

  /**
   * Returns the URL of Grow's hosted card form. Card numbers must be typed
   * there (Grow exposes no card API). Show it in a web surface; the form
   * posts {action:'web_wallet_sdk', status, data} to its parent window.
   * Pass that message to handleCreditMessage().
   */
  async function payCredit({ parentDomain = origin } = {}) {
    emit('onPaymentStart', { paymentType: 1, paymentName: 'credit' });
    const r = await post(url('default', 'doPayment'), {
      ...base,
      transaction_type_id: PaymentType.CREDIT,
      show_payments_select: 0,
      parent_domain: parentDomain,
    });
    if (Number(r.status) !== 1) { fail('onError', r); throw toError(r); }
    active = { kind: 'credit' };
    return { url: r.data.url };
  }

  function handleCreditMessage(msg) {
    if (!msg || msg.action !== 'web_wallet_sdk') return false;
    if (String(msg.status) === '1') {
      const d = msg.data || {};
      finishSuccess({
        ...d,
        full_name: d.fullName,
        confirmation_number: d.asmachta,
        payment_num: d.allPaymentsNum,
        payment_method: 'credit',
      });
    } else {
      fail('onError', msg);
    }
    return true;
  }

  // ---------- Bit ----------

  /**
   * web:    returns { qr } (data-URI image) and polls until paid.
   * mobile: returns { link } to open in the Bit app and polls until paid.
   */
  async function payBit() {
    emit('onPaymentStart', { paymentType: 6, paymentName: 'bit' });
    let bitId;
    let out;
    if (platform === 'web') {
      const r = await post(url('default', 'doPayment'), {
        ...base,
        payment_num: 1,
        type_id: ChargeType.ONE_PAYMENT,
        transaction_type_id: PaymentType.BIT,
        platform: 'generate_qr',
      });
      if (r.err !== '' && r.err != null) { fail('onError', r); throw toError(r); }
      bitId = r.data.payment_id;
      out = { qr: r.data.binary_qr };
    } else {
      await saveChangedFields();
      const bp = draw.bit_paymentArr || {};
      bitId = bp.bit_payment_id;
      // The Bit payment id rides along, so an app reopened from scratch can
      // still finish this payment (finishBitReturn).
      out = { link: withBitReturn(bp.application_link, returnUrl && bitId ? setQuery(returnUrl, BIT_RETURN_KEY, bitId) : returnUrl) };
    }
    active = { kind: 'bit', id: bitId };
    restartPolling = () => pollBit();
    pollBit();
    return out;
  }

  function pollBit() {
    const interval = Number(params().bit_status_polling_interval_seconds || 5);
    startPolling('bit', async (signal) => {
      const r = await post(url('default', 'getBitPaymentStatus'),
        { ...base, bit_payment_id: active.id }, {}, signal);
      if (r?.data?.status !== 1) { fail('onError', r); return false; }
      const s = Number(r.data.payment_status);
      if (s === 3) return true;                 // pending
      if (s === 1 || s === 2) { await finalizeBit(); return false; }
      fail('onError', r);
      return false;
    }, interval);
  }

  async function finalizeBit() {
    const r = await post(url('default', 'setBitPayment'), { bit_payment_id: active.id });
    if (Number(r.status) === 0) {
      if (r.data?.bitArr?.bit_payment_id) draw.bit_paymentArr = { ...draw.bit_paymentArr, ...r.data.bitArr };
      fail('onError', r);
      return;
    }
    const d = r.data.wallet_sdk_dataArr || {};
    finishSuccess({ ...d, confirmation_number: d.asmachta, payment_method: 'bit' });
  }

  /**
   * Bit reopened the app after approval, but this wallet no longer runs the
   * payment (the app was closed meanwhile). Finish it the way Grow's own
   * finish page does: setBitPayment with zone=return. Fires onSuccess or
   * onError like a normal payment. true = paid.
   */
  async function finishBitReturn(bitPaymentId) {
    await loadParams();
    let r;
    try {
      r = await post(`${url('default', 'setBitPayment')}/?bit_payment_id=${encodeURIComponent(bitPaymentId)}&zone=return`, {});
    } catch (e) {
      fail('onError', String(e));
      return false;
    }
    if (Number(r.status) === 0) { fail('onError', r); return false; }
    const d = r.data?.wallet_sdk_dataArr || {};
    finishSuccess({ ...d, confirmation_number: d.asmachta, payment_method: 'bit' });
    return true;
  }

  async function cancelBit() {
    await haltPolling();
    if (!active) return false; // the last status check already settled it
    const r = await post(url('default', 'cancelBitPayment'), { ...base, bit_payment_id: active?.id });
    if (Number(r.status) === 0) {
      cancelMessage = r.err?.message || '';
      if (r.err?.id?.id === ERR_BIT_ALREADY_DONE) { pollBit(); return false; }
      log("cancel refused, payment still active: polling again", r); pollBit(); // e.g. Bit 274 / 276
      return false;
    }
    if (platform !== 'web' && r.data?.bit_payment_id) draw.bit_paymentArr = r.data; // fresh link for retry
    emit('onPaymentCancel', { paymentType: 6, paymentName: 'bit' });
    active = null;
    return true;
  }

  // ---------- bank transfer ----------

  async function getBankBranches(bankCode) {
    const u = `${url('default', 'getBankBranches/')}?bank_code=${encodeURIComponent(bankCode)}`;
    log(`GET ${u}`);
    const r = await (await fetchImpl(u, { credentials: 'omit' })).json();
    log('<- getBankBranches', r);
    if (r.status !== 1) throw toError(r);
    // Grow returns an object keyed by branch code; give callers a list.
    return Object.values(r.data?.bank_branchesArr || {})
      .sort((a, b) => Number(a.branch_code) - Number(b.branch_code));
  }

  async function validateBankAccount({ bank_code, branch_code, bank_account }) {
    const r = await post(url('default', 'bankAccountValidation'), { bank_code, branch_code, bank_account });
    return r.err === '' ? { valid: true } : { valid: false, message: r.err?.message, raw: r };
  }

  /**
   * fields: bank_code (+ branch_code, bank_account, account_owner_name when
   * the page's display fields ask for them).
   * Returns { deepLink, qr, isRedirect } and polls until paid.
   */
  async function payBankTransfer(fields = {}) {
    emit('onPaymentStart', { paymentType: 15, paymentName: 'bank_transfer' });
    Object.assign(base, fields);
    const r = await post(url('default', 'doPayment'), {
      ...base,
      payment_num: 1,
      transaction_type_id: PaymentType.BANK_TRANSFER,
      type_id: ChargeType.ONE_PAYMENT,
    });
    if (Number(r.status) === 0) { fail('onError', r); throw toError(r); }
    const e2e = r.data.end_to_end_id;
    active = { kind: 'bank', id: e2e };
    restartPolling = () => pollBank();
    const out = { isRedirect: Boolean(r.data.isRedirect), endToEndId: e2e };
    if (out.isRedirect) {
      linkCtl = new AbortController();
      const link = await waitForBankLink(e2e, linkCtl.signal);
      linkCtl = null;
      out.deepLink = link.deep_link;
      out.qr = link.binary_qr;
    }
    pollBank();
    return out;
  }

  // Stopped by cancel/close (stopLinkWait): then it throws an AbortError and
  // reports nothing.
  async function waitForBankLink(e2e, signal) {
    const interval = Number(params().bank_transfer_status_polling_interval_seconds || 5);
    for (;;) {
      if (signal.aborted) throw abortError();
      let r;
      try {
        r = await post(url('default', 'getInstantPaymentDeepLink'), { end_to_end_id: e2e, platform }, {}, signal);
      } catch (e) {
        throw signal.aborted ? abortError() : e;
      }
      if (signal.aborted) throw abortError();
      if (Number(r.status) === 0) { fail('onError', r); throw toError(r); }
      if (r.data?.binary_qr || r.data?.deep_link) return r.data;
      await sleep(interval * 1000, signal);
    }
  }

  function pollBank() {
    const interval = Number(params().bank_transfer_status_polling_interval_seconds || 5);
    startPolling('bank', async (signal) => {
      const r = await post(url('default', 'getInstantPaymentStatus'),
        { ...base, end_to_end_id: active.id }, {}, signal);
      if (r?.data?.status !== 1) { fail('onError', r); return false; }
      const s = Number(r.data.payment_status);
      if (s === 3) return true; // pending
      if (s === 1) {
        finishSuccess({
          full_name: base.business_name,
          confirmation_number: r.data.grow_reference,
          masav_reference: active.id,
          payment_method: 'bank_transfer',
        });
        return false;
      }
      // 2 rejected, 4 canceled, 5 canceled by Grow (Grow's SDK: onError for all)
      fail('onError', r);
      return false;
    }, interval);
  }

  async function cancelBankTransfer() {
    stopLinkWait();
    await haltPolling();
    if (!active) return false;
    const r = await post(url('default', 'cancelInstantPayment'), { end_to_end_id: active?.id });
    if (Number(r.status) === 0) {
      cancelMessage = r.err?.message || '';
      if (Number(r.err?.id) === ERR_BANK_ALREADY_DONE) { pollBank(); return false; }
      log("cancel refused, payment still active: polling again", r); pollBank();
      return false;
    }
    emit('onPaymentCancel', { paymentType: 15, paymentName: 'bank_transfer' });
    active = null;
    return true;
  }

  // ---------- Google Pay ----------
  // As Grow's web SDK (its google_pay service): doPayment with type 14, Google's
  // loadPaymentData, then chargePaymentToken with the token. The Google Pay
  // sheet itself is native, so the app runs it between start and complete.

  const GPAY_API = { apiVersion: 2, apiVersionMinor: 0 };

  function gpayData() {
    if (!draw?.googlePayData) throw new Error('Grow sent no googlePayData');
    return draw.googlePayData;
  }

  /**
   * For Google's isReadyToPay. environment is Grow's value, which is
   * 'PRODUCTION' even on Grow's sandbox.
   */
  function googlePayConfig() {
    const g = gpayData();
    return {
      environment: g.environment,
      isReadyToPayRequest: { ...GPAY_API, allowedPaymentMethods: [g.baseCardPaymentMethod] },
    };
  }

  /**
   * Opens the payment at Grow and returns { request, environment }: the
   * PaymentDataRequest to show in Google's sheet. Then call
   * completeGooglePay(paymentData), or abortGooglePay() if the user closed it.
   */
  async function startGooglePay() {
    emit('onPaymentStart', { paymentType: PaymentType.GOOGLE_PAY, paymentName: 'google_pay' });
    const g = gpayData();
    const fields = displayFieldsFor(PaymentType.GOOGLE_PAY);
    const has = (id) => fields.some((f) => f.id === id);
    const card = JSON.parse(JSON.stringify({
      ...g.baseCardPaymentMethod, tokenizationSpecification: g.tokenizationSpecification,
    }));
    const request = { ...GPAY_API };
    // Grow wants customer details for this method: ask Google Pay for them.
    if (fields.length) {
      request.emailRequired = has(4);
      card.parameters.billingAddressRequired = true;
      card.parameters.billingAddressParameters = { format: has(512) ? 'FULL' : 'MIN', phoneNumberRequired: has(2) };
    }
    request.allowedPaymentMethods = [card];
    request.transactionInfo = {
      countryCode: 'IL', currencyCode: 'ILS', totalPriceStatus: 'FINAL', totalPrice: String(draw.sum),
    };
    // The web SDK also sends merchantOrigin and authJwt, which only web uses.
    request.merchantInfo = { merchantName: g.businessName, merchantId: g.merchantId };

    const r = await post(url('default', 'doPayment'), { ...base, transaction_type_id: PaymentType.GOOGLE_PAY });
    if (r.err != null && r.err !== '') { fail('onError', r); throw toError(r); }
    active = { kind: 'google_pay', process: r.data || {}, fields };
    return { request, environment: g.environment };
  }

  /** Charges Google's PaymentData at Grow. true = paid (onSuccess fired). */
  async function completeGooglePay(paymentData) {
    if (active?.kind !== 'google_pay') throw new Error('No Google Pay payment in progress');
    const { process, fields } = active;
    const pm = paymentData?.paymentMethodData || {};
    const userDetails = {};
    if (fields.length) {
      const b = pm.info?.billingAddress || {};
      const from = {
        1: ['name', b.name],
        2: ['phone', b.phoneNumber],
        4: ['email', paymentData.email],
        512: ['address', [b.address1, b.locality, b.countryCode, b.postalCode].filter(Boolean).join(', ')],
      };
      for (const f of fields) if (from[f.id]) userDetails[from[f.id][0]] = from[f.id][1];
    }
    let r;
    try {
      r = await post(url('default', 'chargePaymentToken'), {
        token_type: 'GooglePay',
        card_token: pm.tokenizationData?.token,
        initial_payment_id: process.initial_payment_id ?? base.initial_payment_id,
        // Grow's SDK sends this through URLSearchParams even when doPayment
        // returned none, i.e. as the text "undefined"; Grow's server rejects
        // the request when the field is missing ("חסרים נתונים:process_code").
        process_code: String(process.process_code),
        ...flattenForm(pm.info, 'info'),
        ...flattenForm(userDetails, 'user_details'),
      });
    } catch (e) {
      active = null;
      fail('onError', String(e));
      return false;
    }
    active = null;
    if (Number(r.status) === 0) { fail('onError', r); return false; }
    const d = r.data?.wallet_sdk_dataArr || {};
    finishSuccess({ ...d, confirmation_number: d.asmachta, payment_method: 'google_pay' });
    return true;
  }

  /**
   * Google's sheet ended without a payment. No argument: the user closed it,
   * and Grow's SDK just returns to the methods. With an error message: Google
   * Pay failed, which Grow reports as onError.
   */
  function abortGooglePay(error) {
    if (active?.kind === 'google_pay') active = null;
    if (error !== undefined) { fail('onError', String(error)); return; }
    if (expired) timeUp();
  }

  // ---------- PayBox ----------

  /** web: { qr }.  mobile: { link } to open in the PayBox app. Polls until paid. */
  async function payPayBox() {
    emit('onPaymentStart', { paymentType: 5, paymentName: 'paybox' });
    let txId;
    let out;
    if (platform === 'web') {
      const r = await post(url('default', 'doPayment'), {
        ...base, platform: 'generate_qr', transaction_type_id: PaymentType.PAYBOX,
      });
      if (Number(r.status) === 0) { fail('onError', r); throw toError(r); }
      txId = r.data.l;
      out = { qr: r.data.binary_qr };
    } else {
      if (!payboxData) throw new Error('PayBox not available for this payment');
      await saveChangedFields();
      txId = payboxData.l;
      out = { link: buildPayboxLink() };
    }
    active = { kind: 'paybox', id: txId };
    restartPolling = () => pollPayBox();
    pollPayBox();
    return out;
  }

  function buildPayboxLink() {
    const { payboxApplicationLink, payboxApplicationLinkParametersArr: map = {} } = payboxData;
    let link = payboxApplicationLink;
    for (const [baseKey, urlKey] of Object.entries(map)) {
      if (base[baseKey] != null) link = setQuery(link, urlKey, base[baseKey]);
    }
    const typeKey = map.type_id;
    const numKey = map.payment_num;
    if (typeKey && numKey) {
      if ('overridePaymentNum' in payboxData && 'overridePaymentType' in payboxData) {
        link = setQuery(link, typeKey, payboxData.overridePaymentType);
        link = setQuery(link, numKey, payboxData.overridePaymentNum);
      } else if (Number(getQuery(link, typeKey)) === 1 && Number(getQuery(link, numKey)) === 180) {
        link = setQuery(link, numKey, 0);
      }
    }
    return link;
  }

  function pollPayBox() {
    const interval = Number(params().paybox_transaction_interval_seconds || 5);
    startPolling('paybox', async (signal) => {
      const r = await post(url('payboxPhp', 'getPayBoxTransactionStatus'),
        { ...base, l: active.id }, {}, signal);
      if (Number(r.status) === 0) { fail('onError', r); return false; }
      const s = Number(r.data.payment_status);
      if (s === 3) return true; // pending
      if (s === 1) {
        const d = r.data.wallet_sdk_dataArr || {};
        finishSuccess({ ...d, confirmation_number: d.asmachta, payment_method: 'paybox' });
        return false;
      }
      if (s === 2) {
        if (r.data.startPayBoxResponseArr) payboxData = r.data.startPayBoxResponseArr; // retry link
        fail('onError', r);
        return false;
      }
      if (s === 4) {
        stopAll();
        emit('onTimeout', { status: 0, message: tr('sdk_timeout_error__handle_message', 'PayBox timeout') });
        return false;
      }
      fail('onError', r);
      return false;
    }, interval);
  }

  async function cancelPayBox() {
    await haltPolling();
    if (!active) return false;
    // Only `l`: with the full request base Grow answers "payment type does not
    // match number of payments" and refuses.
    const r = await post(url('payboxPhp', 'cancelPayBoxTransaction'), { l: active?.id });
    if (Number(r.status) === 0) {
      cancelMessage = r.err?.message || '';
      if (Number(r.err?.id) === ERR_PAYBOX_ALREADY_DONE) { pollPayBox(); return false; }
      log("cancel refused, payment still active: polling again", r); pollPayBox();
      return false;
    }
    const next = r.data?.startPayBoxResponseArr;
    if (platform !== 'web' && next?.l) payboxData = next;
    emit('onPaymentCancel', { paymentType: 5, paymentName: 'paybox' });
    active = null;
    return true;
  }

  // ---------- shared ----------

  // Same payload as Grow's SDK (Be() in its runtime).
  function finishSuccess(d) {
    stopAll();
    log('payment data', d);
    emit('onSuccess', {
      status: 1,
      data: {
        payment_sum: draw?.sum ?? d.sum ?? d.payment_sum,
        full_name: d.full_name,
        payment_method: d.payment_method,
        // Grow's SDK reads payment_num from the method's own data (NaN for
        // Bit/bank, which never carry it); we fall back to what was sent.
        number_of_payments: Number(d.payment_num ?? base?.payment_num ?? 1),
        confirmation_number: d.confirmation_number,
        masav_reference: d.masav_reference,
      },
    });
  }

  function dropMethod(t) {
    draw.transaction_typesArr = draw.transaction_typesArr.filter((x) => x !== t);
  }

  /**
   * Cancel the payment in progress. true = cancelled (or nothing to cancel).
   * false = Grow refused: usually the payment already went through. Status
   * checks are running again, so onSuccess follows; cancelMessage has Grow's
   * reason.
   */
  async function cancel() {
    cancelMessage = '';
    if (!active) return true;
    let ok;
    switch (active.kind) {
      case 'bit': ok = await cancelBit(); break;
      case 'bank': ok = await cancelBankTransfer(); break;
      case 'paybox': ok = await cancelPayBox(); break;
      default: stopPolling(); active = null; ok = true;
    }
    // The session ran out while this payment was open: time out now.
    if (ok && expired) timeUp();
    return ok;
  }

  /**
   * The payment-button logos Grow's own wallet shows, read from the same
   * runtime template its web SDK loads (html/w.html). Returns SVG markup by
   * method: { credit, bit, paybox }. Missing entries mean "use a text label".
   */
  async function getButtonLogos() {
    try {
      const cache = sharedCache(fetchImpl, environment);
      const root = await getRuntimeRoot();
      const logos = await once(cache, 'logos', async () => {
        const html = await (await fetchImpl(`${root}/html/w.html`)).text();
        const out = {};
        for (const [key, id] of [['credit', 'credit'], ['bit', 'bit'], ['paybox', 'paybox']]) {
          const i = html.indexOf(`-btn-${id}"`);
          if (i < 0) continue;
          const m = /src="data:image\/svg\+xml;base64,([^"]+)"/.exec(html.slice(i, i + 20000));
          if (m) out[key] = decodeBase64(m[1]);
        }
        // Nothing found: don't keep it, try again next time.
        if (!Object.keys(out).length) throw new Error('no button art in w.html');
        return out;
      });
      return { ...logos };
    } catch (e) {
      log('button logos unavailable', String(e));
      return {};
    }
  }

  return {
    open, preload, close, setFields, getButtonLogos, displayFieldsFor, describe: () => (draw ? describe() : null),
    payCredit, handleCreditMessage,
    googlePayConfig, startGooglePay, completeGooglePay, abortGooglePay,
    payBit, finishBitReturn, payBankTransfer, getBankBranches, validateBankAccount, payPayBox,
    cancel, pause, resume,
    get secondsLeft() { return secondsLeft; },
    /** True while a Bit / PayBox / bank-transfer payment waits for the customer. */
    /** The Bit payment this wallet is running, or null. */
    get activeBitId() { return active?.kind === 'bit' ? active.id : null; },
    get paying() { return Boolean(active && active.kind !== 'credit' && active.kind !== 'google_pay'); },
    /** Grow's reason for the last refused cancel ('' if none). */
    get cancelMessage() { return cancelMessage; },
  };
}

// display_fields ids -> request keys (Grow's runtime: FULL_NAME 1, PHONE 2, ...).
const FIELD_KEYS = { 1: 'full_name', 2: 'phone', 4: 'email', 8: 'invoice_name', 16: 'invoice_license_number', 512: 'address' };

// ---------- helpers ----------
function decodeBase64(b64) {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    try { return decodeURIComponent(bin.split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')); }
    catch { return bin; }
  }
  return globalThis.Buffer.from(b64, 'base64').toString('utf8');
}

// Query key for the Bit payment id on the app's return URL.
const BIT_RETURN_KEY = 'grow_bit';

/** The Bit payment id on a URL Bit reopened the app with, or null. */
export function bitPaymentIdFromUrl(link) {
  if (!link) return null;
  try { return getQuery(link, BIT_RETURN_KEY) || null; } catch { return null; }
}

// Bit's app link carries the page Bit opens after approval in return_scheme,
// tucked inside its j parameter ("<id>&return_scheme=<url>"). Grow points it
// at its web finish page; point it at the app instead. The app finalizes the
// payment itself (status polling, then setBitPayment), as that page would.
function withBitReturn(link, returnUrl) {
  if (!link || !returnUrl) return link;
  try {
    if (getQuery(link, 'return_scheme') != null) return setQuery(link, 'return_scheme', returnUrl);
    const j = getQuery(link, 'j');
    if (j == null || !/(^|&)return_scheme=/.test(j)) return link;
    const parts = j.split('&').map((p) =>
      p.startsWith('return_scheme=') ? `return_scheme=${encodeURIComponent(returnUrl)}` : p);
    return setQuery(link, 'j', parts.join('&'));
  } catch {
    return link;
  }
}

// Plain string helpers instead of URL / URLSearchParams, whose React Native
// implementations are incomplete.
function encodeForm(obj) {
  return Object.entries(obj)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
    .replace(/%20/g, '+');
}
function splitUrl(link) {
  const [noHash, hash = ''] = link.split('#');
  const i = noHash.indexOf('?');
  return {
    path: i < 0 ? noHash : noHash.slice(0, i),
    pairs: i < 0 ? [] : noHash.slice(i + 1).split('&').filter(Boolean).map((p) => {
      const j = p.indexOf('=');
      return j < 0 ? [p, ''] : [p.slice(0, j), p.slice(j + 1)];
    }),
    hash,
  };
}
function getQuery(link, key) {
  const hit = splitUrl(link).pairs.find(([k]) => decodeURIComponent(k) === key);
  return hit ? decodeURIComponent(hit[1].replace(/\+/g, ' ')) : null;
}
function setQuery(link, key, value) {
  const { path, pairs, hash } = splitUrl(link);
  const v = encodeURIComponent(String(value));
  const idx = pairs.findIndex(([k]) => decodeURIComponent(k) === key);
  if (idx >= 0) pairs[idx] = [pairs[idx][0], v];
  else pairs.push([encodeURIComponent(key), v]);
  return `${path}?${pairs.map(([k, val]) => `${k}=${val}`).join('&')}${hash ? `#${hash}` : ''}`;
}
// Nested object -> form keys, as the web SDK's N(): info[cardNetwork],
// info[assuranceDetails][...]. Only strings and numbers are sent.
function flattenForm(obj, prefix) {
  const out = {};
  const walk = (o, p) => {
    for (const k in o || {}) {
      const v = o[k];
      const key = `${p}[${k}]`;
      if (typeof v === 'string' || typeof v === 'number') out[key] = v;
      else if (v && typeof v === 'object') walk(v, key);
    }
  };
  walk(obj, prefix);
  return out;
}
function clean(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === undefined) continue;
    out[k] = String(v); // same as the runtime's new URLSearchParams(obj)
  }
  return out;
}
function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out;
}
function toError(r) {
  const e = new Error(r?.err?.message || r?.message || 'Grow request failed');
  e.response = r;
  return e;
}
// Resolves after ms, or early when signal aborts (the caller checks the signal).
const sleep = (ms, signal) => new Promise((r) => {
  const t = setTimeout(r, ms);
  signal?.addEventListener?.('abort', () => { clearTimeout(t); r(); }, { once: true });
});
const abortError = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' });
