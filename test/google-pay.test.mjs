// Runs against a fake Grow (no network). node test/run.mjs
const CLIENT = new URL('../src/grow-headless.js', import.meta.url).href;
const { createGrowWallet } = await import(CLIENT);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const parse = (b) => Object.fromEntries(b.split('&').map((p) => p.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' ')))));
function mock({ charge = { status: 1, data: { wallet_sdk_dataArr: { asmachta: 'G1', full_name: 'Dana', payment_num: '1' } } }, display = {} } = {}) {
  const bodies = {};
  const json = (o) => ({ json: async () => o });
  const f = async (u, init) => {
    const path = String(u).split('/').pop();
    if (init?.body) bodies[path] = parse(init.body);
    if (path === 'api-versions.json') return json({ 1: { dev: 'v9' } });
    if (path === 'params.json') return json({ api: { baseUrls: { default: { url: 'https://g/api' }, paybox: { url: 'https://g/pb' } } } });
    if (path === 'drawWalletPageData') return json({ status: 1, data: {
      sum: '12.5', seconds_left: 100, transaction_typesArr: ['1', '14'], display_fields: display,
      do_payment_base_requestArr: { page_hash: 'h', payment_num: 1, type_id: 2, initial_payment_id: 'IP0' },
      googlePayData: { environment: 'PRODUCTION', businessName: 'Biz', merchantId: 'M1', authJwt: 'jwt', merchantOrigin: 'x',
        tokenizationSpecification: { type: 'PAYMENT_GATEWAY', parameters: { gateway: 'hyp', gatewayMerchantId: '45' } },
        baseCardPaymentMethod: { type: 'CARD', parameters: { allowedAuthMethods: ['PAN_ONLY'], allowedCardNetworks: ['VISA'] } } },
    } });
    if (path === 'doPayment') return json({ status: 1, err: '', data: { process_code: 'PC', initial_payment_id: 'IP1' } });
    if (path === 'chargePaymentToken') return json(charge);
    throw new Error('unexpected ' + path);
  };
  return { f, bodies };
}
const run = async (opts, googlePay = true) => {
  const m = mock(opts); const ev = [];
  const events = Object.fromEntries(['onSuccess', 'onError', 'onTimeout', 'onPaymentStart'].map((n) => [n, (p) => ev.push([n, p])]));
  const w = createGrowWallet({ platform: 'android', fetch: m.f, events, googlePay });
  const info = await w.open('h');
  return { m, ev, w, info };
};
const PD = { email: 'd@x.com', paymentMethodData: { type: 'CARD', tokenizationData: { type: 'PAYMENT_GATEWAY', token: '{"sig":"t"}' },
  info: { cardNetwork: 'VISA', cardDetails: '1111', assuranceDetails: { accountVerified: true }, billingAddress: { name: 'Dana C', phoneNumber: '050', address1: 'Herzl 1', locality: 'TLV', countryCode: 'IL' } } } };

{ const { info } = await run({}, false); ok(!info.methods.includes(14), 'Google Pay hidden without googlePay option'); }
{
  const { info, w, m, ev } = await run({});
  ok(info.methods.includes(14), 'Google Pay listed with googlePay option');
  const cfg = w.googlePayConfig();
  ok(cfg.environment === 'PRODUCTION' && cfg.isReadyToPayRequest.allowedPaymentMethods[0].type === 'CARD', 'isReadyToPay request');
  const { request } = await w.startGooglePay();
  ok(m.bodies.doPayment.transaction_type_id === '14', 'doPayment type 14');
  ok(request.allowedPaymentMethods[0].tokenizationSpecification.parameters.gateway === 'hyp', 'tokenization from draw');
  ok(request.transactionInfo.totalPrice === '12.5' && request.transactionInfo.currencyCode === 'ILS', 'transactionInfo');
  ok(request.merchantInfo.merchantId === 'M1' && !('authJwt' in request.merchantInfo), 'merchantInfo without web-only fields');
  ok(!request.emailRequired && !request.allowedPaymentMethods[0].parameters.billingAddressRequired, 'no extra fields when Grow asks none');
  ok(!w.paying, 'Google Pay does not count as paying (no cancel dialog)');
  await w.completeGooglePay(PD);
  const c = m.bodies.chargePaymentToken;
  ok(c.token_type === 'GooglePay' && c.card_token === '{"sig":"t"}' && c.process_code === 'PC' && c.initial_payment_id === 'IP1', 'chargePaymentToken core');
  ok(c['info[cardNetwork]'] === 'VISA' && c['info[cardDetails]'] === '1111' && !('info[assuranceDetails][accountVerified]' in c) && c['info[billingAddress][name]'] === 'Dana C', 'info flattened like the SDK');
  const s = ev.find(([n]) => n === 'onSuccess');
  ok(s && s[1].data.payment_method === 'google_pay' && s[1].data.confirmation_number === 'G1', 'onSuccess google_pay');
}
{
  const display = { a: { id: 4, forTransactionType: [14], required: 1 }, b: { id: 512, forTransactionType: ['14'], required: 1 }, c: { id: 1, forTransactionType: [14], required: 1 } };
  const { w, m } = await run({ display });
  const { request } = await w.startGooglePay();
  const p = request.allowedPaymentMethods[0].parameters;
  ok(request.emailRequired === true && p.billingAddressRequired && p.billingAddressParameters.format === 'FULL' && p.billingAddressParameters.phoneNumberRequired === false, 'asks Google for Grow display fields');
  await w.completeGooglePay(PD);
  const c = m.bodies.chargePaymentToken;
  ok(c['user_details[email]'] === 'd@x.com' && c['user_details[name]'] === 'Dana C' && c['user_details[address]'] === 'Herzl 1, TLV, IL' && !('user_details[phone]' in c), 'user_details sent');
}
{
  const { w, ev } = await run({ charge: { status: 0, err: { message: 'DECLINED_HE' } } });
  await w.startGooglePay();
  ok((await w.completeGooglePay(PD)) === false && ev.some(([n, p]) => n === 'onError' && p.message === 'DECLINED_HE'), 'charge failure -> onError with Grow message');
}
{
  const { w, ev } = await run({});
  await w.startGooglePay(); w.abortGooglePay();
  ok(!ev.some(([n]) => n === 'onError'), 'user closing the sheet fires no error');
  await w.startGooglePay(); w.abortGooglePay('Google Pay error 10: developer error');
  ok(ev.some(([n, p]) => n === 'onError' && p.message.includes('developer')), 'Google Pay failure -> onError');
}

// The wallet's countdown timers would keep Node alive.
process.exit(process.exitCode ?? 0);
