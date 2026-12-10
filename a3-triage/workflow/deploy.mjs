// Creates or updates the A3 workflow in n8n through the n8n API, then publishes it.
// Usage: node a3-triage/workflow/deploy.mjs
// Needs in .env: N8N_BASE_URL, N8N_API_KEY. Adds A3_WEBHOOK_SECRET and A3_WEBHOOK_URL to .env if missing.
import { readFileSync, writeFileSync, appendFileSync } from 'fs';
import { randomBytes } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { buildWorkflow } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const envPath = join(root, '.env');
const readEnv = () => Object.fromEntries(readFileSync(envPath, 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
let env = readEnv();
const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const host = env.N8N_BASE_URL.replace(/\/$/, '');

async function api(method, path, body) {
  const r = await fetch(host + '/api/v1' + path, {
    method, headers: { 'X-N8N-API-KEY': env.N8N_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${t.slice(0, 500)}`);
  return t ? JSON.parse(t) : null;
}

// 1. Webhook secret: kept in .env and in an n8n header-auth credential.
const creds = (await api('GET', '/credentials?limit=250')).data;
let cred = creds.find(c => c.name === config.webhook_credential_name);
if (!env.A3_WEBHOOK_SECRET || !cred) {
  const secret = env.A3_WEBHOOK_SECRET || randomBytes(24).toString('hex');
  if (cred) await api('DELETE', `/credentials/${cred.id}`);
  cred = await api('POST', '/credentials', {
    name: config.webhook_credential_name, type: 'httpHeaderAuth',
    data: { name: config.webhook_header, value: secret },
  });
  if (!env.A3_WEBHOOK_SECRET) appendFileSync(envPath, `\n# A3 triage webhook (n8n)\nA3_WEBHOOK_SECRET=${secret}\n`);
  console.log('webhook credential ready:', cred.name);
}
if (!env.A3_WEBHOOK_URL) appendFileSync(envPath, `A3_WEBHOOK_URL=${host}/webhook/${config.webhook_path}\n`);
env = readEnv();

// 2. Workflow: build, then create or update.
const wf = buildWorkflow();
for (const n of wf.nodes) {
  if (n.credentials && n.credentials.httpHeaderAuth) n.credentials.httpHeaderAuth = { id: cred.id, name: cred.name };
}
writeFileSync(join(here, 'a3-triage.json'), JSON.stringify(wf, null, 2).replace(cred.id, '__WEBHOOK_CREDENTIAL_ID__') + '\n');

const all = (await api('GET', '/workflows?limit=250')).data;
const existing = all.find(w => w.name === config.workflow_name);
let id;
if (existing) {
  id = existing.id;
  if (existing.active) await api('POST', `/workflows/${id}/deactivate`);
  await api('PUT', `/workflows/${id}`, wf);
  console.log('updated workflow', id);
} else {
  id = (await api('POST', '/workflows', wf)).id;
  console.log('created workflow', id);
}
await api('POST', `/workflows/${id}/activate`);
console.log('published:', env.A3_WEBHOOK_URL);
