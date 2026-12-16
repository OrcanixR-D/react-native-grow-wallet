// Runs against a fake Grow (no network). node test/run.mjs
const CLIENT = new URL('../src/grow-headless.js', import.meta.url).href;
const { createGrowWallet } = await import(CLIENT);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
// Same nesting as the sandbox link: j = "<id>&return_scheme=<url-encoded Grow page>", whole j url-encoded again.
const grow = 'https://dev.meshulam.co.il/' + encodeURIComponent('סיום_תשלום_ביט') + '?data=Ry9i+aU4=';
const j = '7F5E23FF-C1EF-4451-9B28-7127C47D4044&return_scheme=' + encodeURIComponent(grow);
const link = 'https://www.bitpay.co.il/app/bitcom-info?i=5640C023-EC2A-4CA4-A5C6-613215FAC6C4&j=' + encodeURIComponent(j);
const json = (o) => ({ json: async () => o });
const f = async (u) => {
  const p = String(u).split('/').pop();
  if (p === 'api-versions.json') return json({ 1: { dev: 'v9' } });
  if (p === 'params.json') return json({ api: { baseUrls: { default: { url: 'https://g/api' }, paybox: { url: 'https://g/pb' } } } });
  if (p === 'drawWalletPageData') return json({ status: 1, data: { sum: '1', seconds_left: 100, transaction_typesArr: [6],
    do_payment_base_requestArr: { page_hash: 'h' }, bit_paymentArr: { bit_payment_id: 'b1', application_link: link }, parameters: { bit_status_polling_interval_seconds: 100 } } });
  return json({ status: 1, data: { status: 1, payment_status: 3 } });
};
const parse = (l) => { const u = new URL(l); const jj = u.searchParams.get('j'); return { i: u.searchParams.get('i'), id: jj.split('&')[0], ret: new URLSearchParams(jj.slice(jj.indexOf('&') + 1)).get('return_scheme') }; };
for (const ret of ['exp://10.0.0.2:8081/--/grow-return', 'growexpodemo://grow-return']) {
  const w = createGrowWallet({ platform: 'iphone', fetch: f, returnUrl: ret });
  await w.open('h'); const { link: out } = await w.payBit(); w.close();
  const a = parse(link), b = parse(out);
  ok(b.ret === ret + (ret.includes('?') ? '&' : '?') + 'grow_bit=b1', `return_scheme -> ${b.ret}`);
  ok(a.i === b.i && a.id === b.id, 'i and j id unchanged');
  ok(out.includes('%26return_scheme%3D'), 'same nesting/encoding as Grow');
}
{ const w = createGrowWallet({ platform: 'iphone', fetch: f }); await w.open('h'); const { link: out } = await w.payBit(); w.close();
  ok(out === link, 'no returnUrl: link untouched'); }
console.log('before:', parse(link).ret);

// ---- recovery after the app was closed ----
const { bitPaymentIdFromUrl } = await import(CLIENT);
{
  const w = createGrowWallet({ platform: 'iphone', fetch: f, returnUrl: 'growexpodemo://grow-return' });
  await w.open('h'); const { link: out } = await w.payBit();
  const ret = parse(out).ret;
  ok(ret === 'growexpodemo://grow-return?grow_bit=b1', 'return URL carries the Bit id: ' + ret);
  ok(bitPaymentIdFromUrl(ret) === 'b1' && bitPaymentIdFromUrl('exp://1.2.3.4:8081/--/grow-return?grow_bit=b1') === 'b1', 'id read back from growexpodemo:// and exp:// URLs');
  ok(bitPaymentIdFromUrl('growexpodemo://other') === null && bitPaymentIdFromUrl(null) === null, 'no id -> null');
  ok(w.activeBitId === 'b1', 'activeBitId while paying');
  w.close();
}
async function recover(resp) {
  const seen = []; const ev = [];
  const g = async (u, init) => { const p = String(u); seen.push([p, init?.body]);
    if (p.endsWith('api-versions.json')) return json({ 1: { dev: 'v9' } });
    if (p.endsWith('params.json')) return json({ api: { baseUrls: { default: { url: 'https://g/api' } } } });
    return json(resp); };
  const events = Object.fromEntries(['onSuccess', 'onError'].map((n) => [n, (p) => ev.push([n, p])]));
  const w = createGrowWallet({ platform: 'iphone', fetch: g, events });
  const res = await w.finishBitReturn('80331');
  return { res, ev, call: seen.find(([p]) => p.includes('setBitPayment')) };
}
{
  const { res, ev, call } = await recover({ status: 1, data: { wallet_sdk_dataArr: { asmachta: 'A9', full_name: 'Dana', sum: '1.00', payment_num: '1' } } });
  ok(call?.[0] === 'https://sandbox.meshulam.co.il/api/light/web/1.0/setBitPayment/?bit_payment_id=80331&zone=return', 'same call as Grow finish page: ' + call?.[0]);
  const s = ev.find(([n]) => n === 'onSuccess');
  ok(res === true && s?.[1].data.confirmation_number === 'A9' && s?.[1].data.payment_method === 'bit' && s?.[1].data.payment_sum === '1.00', 'onSuccess with Grow data');
}
{
  const { res, ev } = await recover({ status: 0, err: { message: 'DECLINED_HE' } });
  ok(res === false && ev.some(([n, p]) => n === 'onError' && p.message === 'DECLINED_HE'), 'declined -> onError with Grow message');
}

// The wallet's countdown timers would keep Node alive.
process.exit(process.exitCode ?? 0);
