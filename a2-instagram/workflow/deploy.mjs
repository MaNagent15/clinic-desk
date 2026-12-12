// Creates or updates the A2 workflow in n8n through the API and publishes it.
// Usage: node a2-instagram/workflow/deploy.mjs
// Needs in .env: N8N_BASE_URL, N8N_API_KEY, ZERNIO_API_KEY, ZERNIO_ACCOUNT_ID, A3_WEBHOOK_URL. Creates ZERNIO_WEBHOOK_SECRET if empty.
// Secrets are put into the workflow only inside n8n; the file in the repo keeps placeholders.
import { readFileSync, writeFileSync } from 'fs';
import { randomBytes } from 'crypto';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { buildWorkflow } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, '..', '..', '.env');
const parseEnv = () => Object.fromEntries(readFileSync(envPath, 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
let env = parseEnv();
const config = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const host = env.N8N_BASE_URL.replace(/\/$/, '');
for (const k of ['N8N_API_KEY', 'ZERNIO_API_KEY', 'ZERNIO_ACCOUNT_ID', 'A3_WEBHOOK_URL']) if (!env[k]) throw new Error(k + ' is empty in .env');

// The webhook secret: set every ZERNIO_WEBHOOK_SECRET= line (the file may hold duplicates) if empty.
if (!env.ZERNIO_WEBHOOK_SECRET) {
  const secret = randomBytes(24).toString('hex');
  const lines = readFileSync(envPath, 'utf8').split(/\r?\n/).map(l => (l === 'ZERNIO_WEBHOOK_SECRET=' ? 'ZERNIO_WEBHOOK_SECRET=' + secret : l));
  writeFileSync(envPath, lines.join('\n'));
  env = parseEnv();
  console.log('created ZERNIO_WEBHOOK_SECRET in .env');
}

async function api(method, path, body) {
  const r = await fetch(host + '/api/v1' + path, {
    method, headers: { 'X-N8N-API-KEY': env.N8N_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

// Credential for the Zernio API (Authorization header). Recreated each time so the key stays in sync with .env.
const creds = (await api('GET', '/credentials?limit=250')).data;
const old = creds.find(c => c.name === config.zernio_credential_name);
if (old) await api('DELETE', `/credentials/${old.id}`);
const zCred = await api('POST', '/credentials', { name: config.zernio_credential_name, type: 'httpHeaderAuth', data: { name: 'Authorization', value: 'Bearer ' + env.ZERNIO_API_KEY } });
const a3Cred = creds.find(c => c.name === config.a3_credential_name);
if (!a3Cred) throw new Error('n8n credential "' + config.a3_credential_name + '" not found (deploy A3 first)');

let wf = JSON.stringify(buildWorkflow());
const fill = s => s
  .replaceAll('__ZERNIO_WEBHOOK_SECRET__', env.ZERNIO_WEBHOOK_SECRET).replaceAll('__ZERNIO_ACCOUNT_ID__', env.ZERNIO_ACCOUNT_ID)
  .replaceAll('__A3_URL__', env.A3_WEBHOOK_URL).replaceAll('__ZERNIO_CREDENTIAL_ID__', zCred.id).replaceAll('__A3_CREDENTIAL_ID__', a3Cred.id);
const body = JSON.parse(fill(wf));
const all = (await api('GET', '/workflows?limit=250')).data;
const existing = all.find(w => w.name === config.workflow_name);
let id;
if (existing) {
  id = existing.id;
  if (existing.active) await api('POST', `/workflows/${id}/deactivate`);
  await api('PUT', `/workflows/${id}`, body);
  console.log('updated workflow', id);
} else {
  id = (await api('POST', '/workflows', body)).id;
  console.log('created workflow', id);
}
await api('POST', `/workflows/${id}/activate`);
const url = `${host}/webhook/${config.webhook_path}`;
console.log('published:', url);
if (!env.ZERNIO_WEBHOOK_URL) { writeFileSync(envPath, readFileSync(envPath, 'utf8').replace(/\n*$/, '\n') + `ZERNIO_WEBHOOK_URL=${url}\n`); console.log('added ZERNIO_WEBHOOK_URL to .env'); }
