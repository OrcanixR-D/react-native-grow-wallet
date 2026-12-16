// Runs against a fake Grow (no network). node test/run.mjs
const CLIENT = new URL('../src/grow-headless.js', import.meta.url).href;
const { createGrowWallet } = await import(CLIENT);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const json = (o) => ({ json: async () => o });
async function hit(opts) {
  const seen = [];
  const f = async (u) => { const p = String(u); seen.push(p);
    if (p.endsWith('api-versions.json')) return json({ 1: { production: '1.4.2', dev: '1.4.3' } });
    if (p.endsWith('params.json')) return json({ api: { baseUrls: {
      default: { url: p.includes('/dev/') ? 'https://dev.meshulam.co.il/api/light/web/1.0' : 'https://sdk.meshulam.co.il/api/light/web/1.0' },
      paybox: { url: 'https://paybox.grow.security/api/providers/server/1.0' } } } });
    return json({ status: 0, err: { message: 'x' } }); };
  const w = createGrowWallet({ platform: 'web', fetch: f, events: { onFailure() {} }, ...opts });
  try { await w.open('h'); } catch {} w.close();
  return seen.find((p) => p.includes('drawWalletPageData'));
}
ok(await hit({ environment: 'PRODUCTION' }) === 'https://secure.meshulam.co.il/api/light/web/1.0/drawWalletPageData', 'PRODUCTION -> secure.meshulam.co.il');
ok(await hit({ environment: 'SANDBOX' }) === 'https://sandbox.meshulam.co.il/api/light/web/1.0/drawWalletPageData', 'SANDBOX -> sandbox.meshulam.co.il');
ok(await hit({}) === 'https://sandbox.meshulam.co.il/api/light/web/1.0/drawWalletPageData', 'default is SANDBOX');
ok(await hit({ environment: 'PRODUCTION', apiBaseUrl: 'https://meshulam.co.il/api/light/web/1.0/' }) === 'https://meshulam.co.il/api/light/web/1.0/drawWalletPageData', 'apiBaseUrl override, trailing slash trimmed');
{ let err = '';
  const w = createGrowWallet({ environment: 'DEV', platform: 'web', fetch: async () => json({ 1: { dev: '1' } }), events: { onFailure() {}, onError() {} } });
  try { await w.open('h'); } catch (e) { err = String(e.message || e); } w.close();
  ok(/SANDBOX or PRODUCTION/.test(err), 'old DEV name rejected with a clear message: ' + err); }

// The wallet's countdown timers would keep Node alive.
process.exit(process.exitCode ?? 0);
