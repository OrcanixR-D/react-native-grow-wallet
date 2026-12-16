// Runs against a fake Grow (no network). node test/run.mjs
const CLIENT = new URL('../src/grow-headless.js', import.meta.url).href;
const { createGrowWallet } = await import(CLIENT);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function mock({ secondsLeft = 3, bitStatus = () => 3, linkAfter = Infinity } = {}) {
  let linkCalls = 0;
  const calls = [];
  const json = (o) => ({ json: async () => o, text: async () => '' });
  const f = async (u, init) => {
    const path = String(u).split('?')[0].split('/').pop();
    calls.push(path);
    if (path === 'api-versions.json') return json({ 1: { dev: 'v9' } });
    if (path === 'params.json') return json({ api: { baseUrls: { default: { url: 'https://g/api' }, paybox: { url: 'https://g/pb' }, payboxPhp: { url: 'https://g/pbp' }, analytics: { url: '' } } } });
    if (path === 'drawWalletPageData') return json({ status: 1, data: {
      sum: '10', seconds_left: secondsLeft, transaction_typesArr: [1, 6, 15], payment_num: '', paymentNumArr: [1, 2],
      do_payment_base_requestArr: { page_hash: 'h', payment_num: 1, type_id: 2, business_name: 'Biz' },
      bit_paymentArr: { bit_payment_id: 'b1', application_link: 'bit://x' },
      parameters: { bit_status_polling_interval_seconds: 0.2, bank_transfer_status_polling_interval_seconds: 0.2 },
      translationsArr: { sdk_timeout_error__handle_message: 'TIMEOUT_HE', sdk_error_message__general_fetch_error: 'GENERAL_HE' },
    } });
    if (path === 'getBitPaymentStatus') return json({ status: 1, data: { status: 1, payment_status: bitStatus() } });
    if (path === 'setBitPayment') return json({ status: 1, data: { wallet_sdk_dataArr: { asmachta: 'A1', full_name: 'Dana Cohen', payment_num: '1' } } });
    if (path === 'doPayment') return json({ status: 1, data: { end_to_end_id: 'e2e', isRedirect: 1 } });
    if (path === 'getInstantPaymentDeepLink') { linkCalls++; return json({ status: 1, data: linkCalls >= linkAfter ? { deep_link: 'bank://x' } : {} }); }
    if (path === 'cancelInstantPayment') return json({ status: 1, data: {} });
    if (path === 'cancelBitPayment') return json({ status: 0, err: { id: { id: 275 }, message: 'ALREADY_PAID_HE' } });
    throw new Error('unexpected ' + path);
  };
  return { f, calls, linkCalls: () => linkCalls };
}

function wallet(m) {
  const ev = [];
  const names = ['onSuccess', 'onFailure', 'onError', 'onTimeout', 'onPaymentCancel'];
  const events = Object.fromEntries(names.map((n) => [n, (p) => ev.push([n, p])]));
  return { w: createGrowWallet({ platform: 'iphone', fetch: m.f, events }), ev };
}

// 1. Time runs out during a Bit payment: no timeout, polling goes on, success arrives.
{
  let paid = false;
  const m = mock({ secondsLeft: 1, bitStatus: () => (paid ? 1 : 3) });
  const { w, ev } = wallet(m);
  await w.open('h');
  await w.payBit();
  await sleep(1600);
  ok(!ev.some(([n]) => n === 'onTimeout'), 'no timeout while Bit payment pending');
  paid = true;
  await sleep(800);
  const s = ev.find(([n]) => n === 'onSuccess');
  ok(!!s, 'success still arrives after the time ran out');
  ok(JSON.stringify(Object.keys(s?.[1].data || {})) === JSON.stringify(['payment_sum', 'full_name', 'payment_method', 'number_of_payments', 'confirmation_number', 'masav_reference']), 'onSuccess keys match Grow');
  ok(s?.[1].data.payment_sum === '10' && s?.[1].data.number_of_payments === 1 && s?.[1].data.confirmation_number === 'A1' && s?.[1].data.payment_method === 'bit', 'onSuccess values');
}

// 2. Time runs out on the methods screen: timeout with Grow's text.
{
  const m = mock({ secondsLeft: 1 });
  const { w, ev } = wallet(m);
  await w.open('h');
  await sleep(1300);
  const t = ev.find(([n]) => n === 'onTimeout');
  ok(t?.[1].message === 'TIMEOUT_HE', 'timeout on methods screen with Grow text');
}

// 3. seconds_left 0 when opening: immediate timeout.
{
  const m = mock({ secondsLeft: 0 });
  const { w, ev } = wallet(m);
  await w.open('h');
  await sleep(50);
  ok(ev.some(([n]) => n === 'onTimeout'), 'expired session times out on open');
}

// 4. Cancel after time ran out during a bank payment → timeout then.
// 5. Bank link wait stops on cancel, no onError later.
{
  const m = mock({ secondsLeft: 1 });
  const { w, ev } = wallet(m);
  await w.open('h');
  let err;
  const p = w.payBankTransfer({ bank_code: '12' }).catch((e) => { err = e; });
  await sleep(1300);
  ok(w.paying, 'paying while waiting for bank link');
  ok(!ev.some(([n]) => n === 'onTimeout'), 'no timeout while bank link pending');
  const r = await w.cancel();
  await p;
  const n = m.linkCalls();
  await sleep(700);
  ok(r === true, 'bank cancel ok');
  ok(err?.name === 'AbortError', 'payBankTransfer rejects with AbortError');
  ok(m.linkCalls() === n, 'link polling stopped after cancel');
  ok(!ev.some(([x]) => x === 'onError'), 'no onError after cancel');
  ok(ev.some(([x]) => x === 'onTimeout'), 'timeout fires after late cancel');
}

// 6. close() also stops the link wait.
{
  const m = mock({ secondsLeft: 100 });
  const { w, ev } = wallet(m);
  await w.open('h');
  const p = w.payBankTransfer({ bank_code: '12' }).catch(() => {});
  await sleep(500);
  w.close();
  await p;
  const n = m.linkCalls();
  await sleep(700);
  ok(m.linkCalls() === n && !ev.some(([x]) => x === 'onError'), 'close stops bank link wait');
}

// 7. Cancel refused (already paid): false + Grow's message, polling resumes → success.
{
  let paid = false;
  const m = mock({ secondsLeft: 100, bitStatus: () => (paid ? 1 : 3) });
  const { w, ev } = wallet(m);
  await w.open('h');
  await w.payBit();
  await sleep(300);
  const r = await w.cancel();
  ok(r === false && w.cancelMessage === 'ALREADY_PAID_HE', 'refused cancel → false + message');
  paid = true;
  await sleep(800);
  ok(ev.some(([n]) => n === 'onSuccess'), 'success after refused cancel');
  w.close();
}
process.exit();

// The wallet's countdown timers would keep Node alive.
process.exit(process.exitCode ?? 0);
