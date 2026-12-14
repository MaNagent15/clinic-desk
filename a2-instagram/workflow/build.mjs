// Builds the n8n workflow JSON for A2 (Instagram DM through Zernio).
// Usage: node a2-instagram/workflow/build.mjs  → writes a2-instagram/workflow/a2-instagram.json
// Placeholders (__ZERNIO_WEBHOOK_SECRET__, __ZERNIO_ACCOUNT_ID__, __A3_URL__) are filled by deploy.mjs and never written to the repo file.
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), 'utf8');

export function buildWorkflow() {
  const config = JSON.parse(read('config.json'));
  const hmacJs = read('hmac.js').replace(/^if \(typeof module.*$/m, '');
  const matchJs = read('match.js').replace(/^if \(typeof module.*$/m, '');
  const answers = Object.fromEntries(JSON.parse(read('../answers.json')).answers.map(a => [a.id, a.text]));

  const verify = `
${hmacJs}
const SECRET = '__ZERNIO_WEBHOOK_SECRET__';
let raw = '';
try { raw = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8'); } catch (e) { raw = ''; }
const headers = $json.headers || {};
const sent = String(headers['x-zernio-signature'] || headers['x-late-signature'] || '').toLowerCase();
const want = raw ? hmacSha256Hex(SECRET, raw) : '';
let same = sent.length === want.length && want.length > 0;
let diff = 0;
for (let i = 0; i < Math.max(sent.length, want.length); i++) diff |= (sent.charCodeAt(i) || 0) ^ (want.charCodeAt(i) || 0);
same = same && diff === 0;
return [{ json: { ok: same, raw: same ? raw : '' } }];`;

  const gate = `
// Only Instagram DMs to our account, and (for the test period) only messages that start with the test phrase.
// Anything else is dropped here: nothing is stored and nobody gets a reply.
let p; try { p = JSON.parse($json.raw); } catch (e) { return []; }
const m = p.message || {};
if (p.event !== 'message.received' || m.direction !== 'incoming' || m.platform !== 'instagram') return [];
if (p.test || p.metadata?.standby) return [];
if (((p.account || {}).accountId || '') !== '__ZERNIO_ACCOUNT_ID__') return [];
let text = String(m.text || '');
if (${config.require_test_phrase}) {
  const re = new RegExp(${JSON.stringify(config.test_phrase_regex)}, 'i');
  if (!re.test(text)) return [];
  text = text.replace(re, '');
}
text = text.trim().slice(0, 4000);
if (!text || !m.conversationId || !m.platformMessageId || !(m.sender || {}).id) return [];
return [{ json: { text, conversation_id: String(m.conversationId), message_id: String(m.platformMessageId), sender_id: String(m.sender.id) } }];`;

  const saveSql = `
WITH inp AS (SELECT $1::jsonb AS j),
p AS (
  INSERT INTO patients (instagram_username, language)
  SELECT 'ig_test_' || right(j->>'sender_id', 6), 'fa' FROM inp
  ON CONFLICT (instagram_username) DO UPDATE SET instagram_username = EXCLUDED.instagram_username
  RETURNING id
),
cv AS (
  INSERT INTO conversations (patient_id, channel, external_ref, last_patient_message_at)
  SELECT p.id, 'instagram', j->>'conversation_id', now() FROM p, inp
  ON CONFLICT (channel, external_ref) DO UPDATE SET last_patient_message_at = now()
  RETURNING id
),
m AS (
  INSERT INTO messages (conversation_id, direction, sender, text, external_id)
  SELECT cv.id, 'incoming', 'patient', j->>'text', j->>'message_id' FROM cv, inp
  ON CONFLICT (external_id) DO NOTHING
  RETURNING id
),
ev AS (
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref)
  SELECT 'instagram', 'incoming', p.id, cv.id, j->>'text', 'fa', j->>'message_id' FROM p, cv, inp
  WHERE EXISTS (SELECT 1 FROM m)
  ON CONFLICT (channel, source_ref) DO NOTHING
  RETURNING id
)
SELECT (SELECT id FROM ev) AS event_id, (SELECT id FROM p) AS patient_id, (SELECT id FROM cv) AS conversation_id;`;

  const logSql = `
WITH inp AS (SELECT $1::jsonb AS j),
m AS (
  INSERT INTO messages (conversation_id, direction, sender, text, external_id)
  SELECT NULLIF(j->>'conversation_id', '')::uuid, 'outgoing', 'agent', j->>'text', NULLIF(j->>'external_id', '') FROM inp
  ON CONFLICT (external_id) DO NOTHING RETURNING id
)
UPDATE conversations SET status = CASE WHEN (SELECT j->>'priority' FROM inp) IN ('P1','P2') THEN 'waiting_staff' ELSE status END
WHERE id = (SELECT NULLIF(j->>'conversation_id', '')::uuid FROM inp)
RETURNING id;`;

  const pickReply = `
${matchJs}
const answers = ${JSON.stringify(answers)};
const r = ${JSON.stringify(config.replies)};
const a3 = $json.error ? null : $json;
const pr = a3 && a3.priority;
// Approved answers only for calm questions; danger signs always get the fixed safety reply.
const found = pr ? matchAnswers($('Gate').first().json.text, a3.type, pr) : [];
const info = found.length ? ${JSON.stringify(config.clinic_prefix)} + found.map(id => answers[id]).join('\\n\\n') : null;
const text = pr === 'P1' ? r.P1 : pr === 'P2' ? r.P2 : info || (pr ? r.other : r.fallback);
const s = $('Save').first().json;
return [{ json: { text, priority: pr || null, conversation_id: s.conversation_id, request_id: a3 && a3.request_id || null } }];`;

  let x = 0;
  const pos = (dx = 220, y = 0) => [(x += dx), y];
  const code = (name, js, y = 0) => ({ name, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos(220, y), parameters: { jsCode: js.trim() } });
  const ifTrue = (name, expr, y = 0) => ({
    name, type: 'n8n-nodes-base.if', typeVersion: 2.2, position: pos(220, y),
    parameters: {
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 },
        conditions: [{ id: name.replace(/\W/g, '') + '1', leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
      options: {},
    },
  });
  const pg = config.postgres_credential;
  const postgres = (name, sql, paramExpr) => ({
    name, type: 'n8n-nodes-base.postgres', typeVersion: 2.5, position: pos(), alwaysOutputData: true,
    parameters: { operation: 'executeQuery', query: sql.trim(), options: { queryReplacement: paramExpr } },
    credentials: { postgres: pg },
  });
  const respond = (name, status, body) => ({
    name, type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: pos(220, status === 200 ? 0 : 200),
    parameters: { respondWith: 'json', responseBody: body, options: { responseCode: status } },
  });

  const nodes = [
    { name: 'In', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: config.webhook_id,
      parameters: { httpMethod: 'POST', path: config.webhook_path, responseMode: 'responseNode', options: { rawBody: true } } },
    code('Verify signature', verify),
    ifTrue('Signature OK?', '={{ $json.ok }}'),
    respond('Reject', 401, '={"error":"bad_signature"}'),
    respond('Accept', 200, '={"ok":true}'),
    code('Gate', gate),
    postgres('Save', saveSql, '={{ [ JSON.stringify($json) ] }}'),
    ifTrue('New message?', '={{ !!$json.event_id }}'),
    { name: 'A3', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(), onError: 'continueRegularOutput',
      parameters: {
        method: 'POST', url: '__A3_URL__', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: `={{ JSON.stringify({ channel: 'instagram', text: $('Gate').first().json.text, language: 'fa', event_id: $json.event_id, patient_id: $json.patient_id, conversation_id: $json.conversation_id }) }}`,
        options: { timeout: 60000 },
      },
      credentials: { httpHeaderAuth: { id: '__A3_CREDENTIAL_ID__', name: config.a3_credential_name } } },
    code('Pick reply', pickReply),
    { name: 'Send reply', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(), onError: 'continueRegularOutput',
      parameters: {
        method: 'POST',
        url: `={{ 'https://zernio.com/api/v1/inbox/conversations/' + encodeURIComponent($('Gate').first().json.conversation_id) + '/messages' }}`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: `={{ JSON.stringify({ accountId: '__ZERNIO_ACCOUNT_ID__', message: $json.text }) }}`,
        options: { timeout: 15000 },
      },
      credentials: { httpHeaderAuth: { id: '__ZERNIO_CREDENTIAL_ID__', name: config.zernio_credential_name } } },
    postgres('Log reply', logSql, `={{ [ JSON.stringify({ conversation_id: $('Pick reply').first().json.conversation_id, text: $('Pick reply').first().json.text, priority: $('Pick reply').first().json.priority, external_id: ($json.data && $json.data.messageId) || '' }) ] }}`),
  ];

  const c = {};
  const link = (from, to, out = 0) => {
    c[from] = c[from] || { main: [] };
    while (c[from].main.length <= out) c[from].main.push([]);
    c[from].main[out].push({ node: to, type: 'main', index: 0 });
  };
  link('In', 'Verify signature');
  link('Verify signature', 'Signature OK?');
  link('Signature OK?', 'Accept', 0);
  link('Signature OK?', 'Reject', 1);
  link('Accept', 'Gate');
  link('Gate', 'Save');
  link('Save', 'New message?');
  link('New message?', 'A3', 0);
  link('A3', 'Pick reply');
  link('Pick reply', 'Send reply');
  link('Send reply', 'Log reply');

  // Do not keep execution data of successful runs: the account has real DMs that must not be copied into n8n logs.
  return { name: config.workflow_name, nodes, connections: c,
    settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveDataErrorExecution: 'none', saveManualExecutions: false } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const wf = buildWorkflow();
  writeFileSync(join(here, 'a2-instagram.json'), JSON.stringify(wf, null, 2) + '\n');
  console.log('wrote a2-instagram/workflow/a2-instagram.json:', wf.nodes.length, 'nodes');
}
