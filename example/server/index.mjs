// Demo backend: creates Grow payment processes server-side (Grow blocks this
// call from browsers, and it must not carry your userId/pageCode in the app).
//
//   node server/index.mjs
//
// Sandbox / production flag:
//   GROW_ENV=sandbox|production   default env when the app doesn't send one (default: sandbox)
//   GROW_ALLOWED_ENVS=sandbox,production
//                                 which envs the app may ask for. In a real
//                                 deployment set this to just "production".
// Per-env settings (sandbox falls back to the public example IDs in Grow's docs):
//   GROW_SANDBOX_SERVER,    GROW_SANDBOX_USER_ID,    GROW_SANDBOX_PAGE_CODE
//   GROW_PRODUCTION_SERVER, GROW_PRODUCTION_USER_ID, GROW_PRODUCTION_PAGE_CODE
import http from 'node:http';

const PORT = Number(process.env.PORT || 5180);
const DEFAULT_ENV = process.env.GROW_ENV === 'production' ? 'production' : 'sandbox';
const ALLOWED = (process.env.GROW_ALLOWED_ENVS || 'sandbox,production').split(',').map((s) => s.trim());

const ENVS = {
  sandbox: {
    server: process.env.GROW_SANDBOX_SERVER || 'https://sandbox.meshulam.co.il',
    // Example identifiers published in Grow's docs (sandbox only).
    userId: process.env.GROW_SANDBOX_USER_ID || '4ec1d595ae764243',
    pageCode: process.env.GROW_SANDBOX_PAGE_CODE || 'c34d1f4a546f',
  },
  production: {
    server: process.env.GROW_PRODUCTION_SERVER || 'https://secure.meshulam.co.il',
    userId: process.env.GROW_PRODUCTION_USER_ID || '',
    pageCode: process.env.GROW_PRODUCTION_PAGE_CODE || '',
  },
};

async function createPaymentProcess(envName, input) {
  const env = ENVS[envName];
  if (!env.userId || !env.pageCode) {
    return { status: 0, err: `Missing ${envName.toUpperCase()} credentials: set GROW_${envName.toUpperCase()}_USER_ID and GROW_${envName.toUpperCase()}_PAGE_CODE.` };
  }
  const fd = new FormData();
  const add = (k, v) => v !== undefined && v !== '' && fd.append(k, String(v));
  add('pageCode', env.pageCode);
  add('userId', env.userId);
  add('chargeType', 1);
  add('sum', input.sum || '1');
  add('description', input.description || 'Expo demo order');
  add('successUrl', 'https://example.com/success');
  add('cancelUrl', 'https://example.com/cancel');
  // Send customer details only when we have them. Left out, Grow lists them in
  // display_fields and the wallet asks the customer for them (like Grow's SDK).
  if (input.fullName?.trim()) add('pageField[fullName]', input.fullName.trim());
  if (input.phone?.trim()) add('pageField[phone]', input.phone.trim());
  // Installments: paymentNum fixes the number (no select in the wallet);
  // maxPaymentNum caps the customer's choice. Neither: the page's settings.
  add('paymentNum', input.paymentNum);
  add('maxPaymentNum', input.maxPaymentNum);
  add('notifyUrl', process.env.GROW_NOTIFY_URL); // your webhook: verify + approveTransaction there
  // Payment methods: the page's own settings, unless the caller narrows them.
  (input.transactionTypes || []).forEach((t, i) => add(`transactionTypes[${i}]`, t));

  const res = await fetch(`${env.server}/api/light/server/1.0/createPaymentProcess`, { method: 'POST', body: fd });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { status: 0, err: `Non-JSON response from Grow (${res.status})` };
  }
}

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' });
  res.end(JSON.stringify(body));
};

http
  .createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') return json(res, 204, {});
      if (req.method === 'GET' && req.url === '/api/config') {
        return json(res, 200, {
          defaultEnv: DEFAULT_ENV,
          allowed: ALLOWED,
          configured: Object.fromEntries(Object.entries(ENVS).map(([k, v]) => [k, Boolean(v.userId && v.pageCode)])),
        });
      }
      if (req.method === 'POST' && req.url === '/api/create-payment') {
        let raw = '';
        for await (const c of req) raw += c;
        const input = JSON.parse(raw || '{}');
        const envName = input.env || DEFAULT_ENV;
        if (!ENVS[envName] || !ALLOWED.includes(envName)) {
          return json(res, 400, { status: 0, err: `Environment "${envName}" is not allowed on this server.` });
        }
        const out = await createPaymentProcess(envName, input);
        console.log(`[${envName}] createPaymentProcess →`, out.status === 1 ? `processId ${out.data?.processId}` : out.err);
        return json(res, 200, { env: envName, ...out });
      }
      json(res, 404, { status: 0, err: 'Not found' });
    } catch (e) {
      json(res, 500, { status: 0, err: String(e?.message || e) });
    }
  })
  .listen(PORT, () => {
    console.log(`Grow demo backend on http://localhost:${PORT}`);
    console.log(`  default env: ${DEFAULT_ENV}  allowed: ${ALLOWED.join(', ')}`);
    for (const [k, v] of Object.entries(ENVS)) console.log(`  ${k}: ${v.server}  credentials ${v.userId && v.pageCode ? 'set' : 'MISSING'}`);
  });
