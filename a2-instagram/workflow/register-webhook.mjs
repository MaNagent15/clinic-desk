// Registers (or updates) the Zernio webhook that points to the n8n A2 workflow. Usage: node a2-instagram/workflow/register-webhook.mjs
import { readFileSync } from 'fs';
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const H = { Authorization: 'Bearer ' + env.ZERNIO_API_KEY, 'content-type': 'application/json' };
const base = 'https://zernio.com/api/v1/webhooks/settings';
const body = { name: 'clinic-a2-instagram', url: env.ZERNIO_WEBHOOK_URL, secret: env.ZERNIO_WEBHOOK_SECRET, events: ['message.received'], accountIds: [env.ZERNIO_ACCOUNT_ID], isActive: true };
const list = await (await fetch(base, { headers: H })).json();
const ex = (list.webhooks || []).find(w => w.name === body.name);
const r = await fetch(base, { method: ex ? 'PUT' : 'POST', headers: H, body: JSON.stringify(ex ? { ...body, _id: ex._id } : body) });
const t = await r.text();
console.log(r.status, t.replace(/"secret":"[^"]*"/g, '"secret":"<hidden>"').slice(0, 400));
