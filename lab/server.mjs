// Local test server for the Grow wallet lab.
//   GROW_USER_ID=... GROW_PAGE_CODE=... node server.mjs
// Serves the lab page and creates payment processes server-side (Grow blocks
// createPaymentProcess from browsers).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT || 5180);
const GROW_SERVER = process.env.GROW_SERVER || 'https://sandbox.meshulam.co.il';
const USER_ID = process.env.GROW_USER_ID || '';
const PAGE_CODE = process.env.GROW_PAGE_CODE || '';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

async function createPaymentProcess(input) {
  if (!USER_ID || !PAGE_CODE) {
    return { status: 0, err: 'Set GROW_USER_ID and GROW_PAGE_CODE env vars and restart the server.' };
  }
  const fd = new FormData();
  const add = (k, v) => v !== undefined && v !== '' && fd.append(k, String(v));
  add('pageCode', PAGE_CODE);
  add('userId', USER_ID);
  add('chargeType', 1);
  add('sum', input.sum || '1');
  add('description', input.description || 'Wallet lab test');
  add('successUrl', input.successUrl || 'https://example.com/success');
  add('cancelUrl', input.cancelUrl || 'https://example.com/cancel');
  add('pageField[fullName]', input.fullName || 'Test Buyer');
  add('pageField[phone]', input.phone || '0500000000');
  add('pageField[email]', input.email);
  add('maxPaymentNum', input.maxPaymentNum);
  (input.transactionTypes || []).forEach((t, i) => add(`transactionTypes[${i}]`, t));

  const res = await fetch(`${GROW_SERVER}/api/light/server/1.0/createPaymentProcess`, { method: 'POST', body: fd });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { status: 0, err: `Non-JSON response (${res.status})`, body: text.slice(0, 500) }; }
}

http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/api/create-payment') {
      let raw = '';
      for await (const c of req) raw += c;
      const out = await createPaymentProcess(JSON.parse(raw || '{}'));
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(out));
    }
    if (req.method === 'GET' && req.url === '/api/config') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ configured: Boolean(USER_ID && PAGE_CODE), server: GROW_SERVER }));
    }
    const path = req.url === '/' ? '/index.html' : req.url.split('?')[0];
    if (!/^\/[\w.-]+$/.test(path)) { res.writeHead(404); return res.end(); }
    // The lab runs the library's own client.
    const file = path === '/grow-headless.js' ? join(ROOT, '..', 'src', 'grow-headless.js') : join(ROOT, path);
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain' });
    res.end(String(e.message || e));
  }
}).listen(PORT, () => {
  console.log(`Grow wallet lab on http://localhost:${PORT}  (credentials ${USER_ID && PAGE_CODE ? 'set' : 'MISSING'})`);
});
