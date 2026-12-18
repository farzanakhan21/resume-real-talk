// Local UI harness: real frontend (dist/) + real server code, with fake
// Stripe/Anthropic/Resend and an in-memory DB. Fake checkout lives at
// /__fake_checkout/:id. Usage: npm run build && node scripts/ui-harness.mjs
process.env.RMR_NO_DEFAULT_APP = '1';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
const { startApp, samplePdf } = await import('../test/helpers.mjs');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4173);

const t = await startApp({ config: { APP_URL: `http://localhost:${port}` }, verbose: true });
const outer = express();
outer.get('/__fake_checkout/:id', (req, res) => {
  const s = t.stripe.sessions.get(req.params.id);
  res.send(`<html><body style="font-family:sans-serif;padding:40px"><h1>FAKE STRIPE CHECKOUT</h1><p>${s.customer_email} - $${(s.amount_total/100).toFixed(2)}</p><a id="pay" href="/__fake_pay/${s.id}">Pay</a> <a id="cancel" href="${s._params.cancel_url}">Cancel</a></body></html>`);
});
outer.get('/__fake_pay/:id', (req, res) => {
  const s = t.stripe.complete(req.params.id);
  res.redirect(s._params.success_url.replace('{CHECKOUT_SESSION_ID}', s.id));
});
outer.get('/__emails', (req, res) => res.json(t.resend.sent.map(m => ({ to: m.to, subject: m.subject, attachments: (m.attachments||[]).map(a=>a.filename), links: (m.html.match(/href="([^"]+)"/g)||[]).slice(0,6) }))));
outer.post('/__seed', async (req, res) => {
  const r = await t.analyze(req.query.email || 'seed@example.com');
  res.json(r.data);
});
// patch fake checkout urls to the harness
const origCreate = t.stripe.checkout.sessions.create;
t.stripe.checkout.sessions.create = async (p) => { const s = await origCreate(p); s.url = `http://localhost:${port}/__fake_checkout/${s.id}`; return s; };
outer.use((req, res, next) => (req.url.startsWith('/api/') || req.url.startsWith('/admin')) ? fetch(t.base + req.url, { method: req.method, headers: { ...req.headers, 'x-forwarded-host': `localhost:${port}` }, body: ['GET','HEAD'].includes(req.method) ? undefined : req, duplex: 'half', redirect: 'manual' })
  .then(async r => { res.status(r.status); r.headers.forEach((v, k) => { if (!['content-encoding','transfer-encoding','content-length'].includes(k)) res.setHeader(k, v); }); res.send(Buffer.from(await r.arrayBuffer())); }).catch(next) : next());
outer.use(express.static(path.join(root, 'dist')));
outer.get('*', (req, res) => res.sendFile(path.join(root, 'dist', 'index.html')));
outer.listen(port, () => console.log(`UI harness on http://localhost:${port}`));
