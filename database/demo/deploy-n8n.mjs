// Creates or updates the n8n workflow "mango · clinic · demo-refresh" and publishes it.
// It runs refresh.sql + seed 03 + seed 04 every day at 06:30 Tehran time, and on demand through a webhook
// (POST /webhook/clinic-demo-refresh with the same x-clinic-secret header as A3).
// Usage: node database/demo/deploy-n8n.mjs   (needs N8N_BASE_URL and N8N_API_KEY in .env)
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { refreshSql } from './refresh.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(readFileSync(join(here, '../../.env'), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const host = env.N8N_BASE_URL.replace(/\/$/, '');
const NAME = 'mango · clinic · demo-refresh';
const POSTGRES = { id: 'rQKlJCOBBm69PJV3', name: 'Postgres clinic' };

async function api(method, path, body) {
  const r = await fetch(host + '/api/v1' + path, {
    method, headers: { 'X-N8N-API-KEY': env.N8N_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

const creds = (await api('GET', '/credentials?limit=250')).data;
const hook = creds.find(c => c.name === 'clinic · a3 webhook');
if (!hook) throw new Error('n8n credential "clinic · a3 webhook" not found');

const sql = 'BEGIN;\n' + refreshSql() + '\nCOMMIT;\nSELECT (SELECT count(*) FROM requests WHERE status <> \'done\') AS open_requests, (SELECT count(*) FROM appointments) AS appointments;';
const workflow = {
  name: NAME,
  nodes: [
    { name: 'Every morning', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, position: [0, 0],
      parameters: { rule: { interval: [{ field: 'cronExpression', expression: '30 6 * * *' }] } } },
    { name: 'On demand', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 200], webhookId: '6f0c8a52-3b1e-4c47-9a7e-d3d3d3d30001',
      parameters: { httpMethod: 'POST', path: 'clinic-demo-refresh', authentication: 'headerAuth', responseMode: 'lastNode', options: {} },
      credentials: { httpHeaderAuth: { id: hook.id, name: hook.name } } },
    { name: 'Refresh demo data', type: 'n8n-nodes-base.postgres', typeVersion: 2.5, position: [260, 100],
      parameters: { operation: 'executeQuery', query: sql, options: {} }, credentials: { postgres: POSTGRES } },
  ],
  connections: {
    'Every morning': { main: [[{ node: 'Refresh demo data', type: 'main', index: 0 }]] },
    'On demand': { main: [[{ node: 'Refresh demo data', type: 'main', index: 0 }]] },
  },
  settings: { executionOrder: 'v1', timezone: 'Asia/Tehran', saveDataSuccessExecution: 'none' },
};

const all = (await api('GET', '/workflows?limit=250')).data;
const existing = all.find(w => w.name === NAME);
let id;
if (existing) {
  id = existing.id;
  if (existing.active) await api('POST', `/workflows/${id}/deactivate`);
  await api('PUT', `/workflows/${id}`, workflow);
  console.log('updated workflow', id);
} else {
  id = (await api('POST', '/workflows', workflow)).id;
  console.log('created workflow', id);
}
await api('POST', `/workflows/${id}/activate`);
console.log('published; on demand:', `${host}/webhook/clinic-demo-refresh`);
