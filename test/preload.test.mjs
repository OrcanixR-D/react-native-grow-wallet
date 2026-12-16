// Loading speed: Grow's runtime files are fetched once per environment and
// shared by wallets; PayBox's start overlaps onPageData. No network.
const CLIENT = new URL('../src/grow-headless.js', import.meta.url).href;
const { createGrowWallet } = await import(CLIENT);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64');
const html = ['credit', 'bit', 'paybox']
  .map((id) => `<button id="x-btn-${id}"><img src="data:image/svg+xml;base64,${svg}"/></button>`)
  .join('');

function mock({ payboxMs = 0, failParams = 0 } = {}) {
  const calls = [];
  const json = (o) => ({ json: async () => o, text: async () => '' });
  const f = async (u) => {
    const path = String(u).split('?')[0].split('/').pop();
    calls.push(path);
    if (path === 'api-versions.json') return json({ 1: { dev: 'v9' } });
    if (path === 'params.json') {
      if (failParams-- > 0) throw new Error('offline');
      return json({ api: { baseUrls: { default: { url: 'https://g/api' }, paybox: { url: 'https://g/pb' } } } });
    }
    if (path === 'w.html') return { text: async () => html };
    if (path === 'drawWalletPageData') return json({ status: 1, data: {
      sum: '10', seconds_left: 100, transaction_typesArr: [1, 5], payment_num: '', paymentNumArr: [1],
      do_payment_base_requestArr: { page_hash: 'h', payment_num: 1, type_id: 2 },
      parameters: {}, translationsArr: {},
    } });
    if (path === 'StartPayBoxProcess') {
      await sleep(payboxMs);
      return json({ status: 1, data: { payboxApplicationLink: 'paybox://x' } });
    }
    throw new Error('unexpected ' + path);
  };
  return { f, calls, count: (p) => calls.filter((c) => c === p).length };
}
const make = (m) => createGrowWallet({ platform: 'android', fetch: m.f });

// 1. preload() fetches the runtime files and the button art; later wallets reuse them.
{
  const m = mock();
  const logos = await make(m).preload();
  ok(Object.keys(logos).sort().join() === 'bit,credit,paybox', 'preload returns the button art');
  const w = make(m);
  await w.open('h');
  await w.getButtonLogos();
  w.close();
  const w2 = make(m);
  await w2.open('h');
  w2.close();
  ok(m.count('api-versions.json') === 1, 'version list fetched once for all wallets');
  ok(m.count('params.json') === 1, 'params.json fetched once for all wallets');
  ok(m.count('w.html') === 1, 'button art fetched once for all wallets');
  ok(m.count('drawWalletPageData') === 2, 'page data still fetched for every payment');
}

// 2. A failed runtime fetch is not cached: the next wallet tries again.
{
  const m = mock({ failParams: 1 });
  const logos = await make(m).preload();
  ok(typeof logos === 'object', 'preload never throws');
  const w = make(m);
  await w.open('h');
  w.close();
  ok(m.count('params.json') === 2, 'params.json fetched again after a failure');
}

// 3. onPageData runs alongside the PayBox start, and open() waits for both.
{
  const m = mock({ payboxMs: 300 });
  const w = make(m);
  let seen = null;
  const t0 = Date.now();
  const info = await w.open('h', {
    onPageData: async (pre) => { seen = pre; await sleep(300); },
  });
  const took = Date.now() - t0;
  w.close();
  ok(seen && seen.methods.includes(5), 'onPageData gets the page data before PayBox starts');
  ok(took < 550, `PayBox start and onPageData overlap (${took} ms for two 300 ms steps)`);
  ok(info.methods.includes(5), 'open() resolves after PayBox started');
}

// 4. A throwing onPageData does not break open().
{
  const m = mock();
  const w = make(m);
  const info = await w.open('h', { onPageData: () => { throw new Error('boom'); } });
  w.close();
  ok(info && info.methods.length > 0, 'open() survives a failing onPageData');
}

process.exit(process.exitCode ?? 0);
