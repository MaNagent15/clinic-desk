// Builds the n8n workflow JSON for A2 (Instagram DM through Zernio).
// Usage: node a2-instagram/workflow/build.mjs  → writes a2-instagram/workflow/a2-instagram.json
// Placeholders (__ZERNIO_WEBHOOK_SECRET__, __ZERNIO_ACCOUNT_ID__, __A3_URL__) are filled by deploy.mjs and never written to the repo file.
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), 'utf8');

import { createRequire } from 'module';
const flowSource = () => createRequire(import.meta.url)('./flow.js');

export function buildWorkflow() {
  const config = JSON.parse(read('config.json'));
  const hmacJs = read('hmac.js').replace(/^if \(typeof module.*$/m, '');
  const matchJs = read('match.js').replace(/^if \(typeof module.*$/m, '');
  const flowJs = read('flow.js').replace(/^if \(typeof module.*$/m, '');
  const rulesJs = readFileSync(join(here, '../../a3-triage/rules.js'), 'utf8').replace(/^if \(typeof module.*$/m, '');
  const redFlags = readFileSync(join(here, '../../a3-triage/red-flags.json'), 'utf8');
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

  const parse = `
// Only Instagram DMs to our account. The test phrase is noted here; the Gate decides below.
let p; try { p = JSON.parse($json.raw); } catch (e) { return []; }
const m = p.message || {};
if (p.event !== 'message.received' || m.direction !== 'incoming' || m.platform !== 'instagram') return [];
if (p.test || p.metadata?.standby) return [];
if (((p.account || {}).accountId || '') !== '__ZERNIO_ACCOUNT_ID__') return [];
let text = String(m.text || '');
const re = new RegExp(${JSON.stringify(config.test_phrase_regex)}, 'i');
const phrase = re.test(text.replace(/^[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]+/, ''));
if (phrase) text = text.replace(/^[\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]+/, '').replace(re, '');
text = text.trim().slice(0, 4000);
if (!text || !m.conversationId || !m.platformMessageId || !(m.sender || {}).id) return [];
return [{ json: { text, has_phrase: phrase, conversation_id: String(m.conversationId), message_id: String(m.platformMessageId), sender_id: String(m.sender.id) } }];`;

  const gate = `
// gate_mode "session": a chat opens with the test phrase and stays open while the patient keeps writing (session_hours).
// gate_mode "open": every DM is taken. Anything that does not pass is dropped: nothing is stored and nobody gets a reply.
const g = $('Parse').first().json;
const MODE = ${JSON.stringify(config.gate_mode)};
if (MODE !== 'open' && !g.has_phrase && !$json.known) return [];
return [{ json: g }];`;

  const lookupSql = `
WITH inp AS (SELECT $1::jsonb AS j),
cv AS (SELECT c.id, c.patient_id, c.last_patient_message_at, c.staff_owner FROM conversations c, inp WHERE c.channel = 'instagram' AND c.external_ref = j->>'conversation_id')
SELECT
  coalesce((SELECT staff_owner IS NOT NULL FROM cv), false) AS held,
  coalesce((SELECT last_patient_message_at > now() - make_interval(hours => ${config.session_hours}) FROM cv), false) AS known,
  (SELECT coalesce(jsonb_agg(t.text ORDER BY t.sent_at DESC), '[]'::jsonb) FROM (
     SELECT m.text, m.sent_at FROM messages m WHERE m.conversation_id IN (SELECT id FROM cv) AND m.sender = 'agent'
       AND m.sent_at > now() - make_interval(hours => ${config.session_hours}) ORDER BY m.sent_at DESC LIMIT 3) t) AS agent_texts,
  (SELECT jsonb_build_object('first_name', p.first_name, 'last_name', p.last_name, 'dob', to_char(p.date_of_birth, 'YYYY-MM-DD'))
     FROM patients p WHERE p.id IN (SELECT patient_id FROM cv)) AS patient;`;

  const flowState = `
const RED_FLAGS = ${redFlags.trim()};
${rulesJs}
${flowJs}
const g = $('Gate').first().json;
const L = $('Lookup').first().json;
const isQuestion = /[?؟]/.test(g.text);
const step = (isQuestion || L.held) ? null : openStep(L.agent_texts || []);
const rules = checkRules(g.text, RED_FLAGS);
// An answer to a booking question that shows no danger sign needs no triage: this saves about 2 seconds.
// A chat a colleague has taken over needs triage only when the local rules see a danger sign.
const quiet = !rules.priority && !(rules.rule_hits || []).length;
const skip = (!!step || !!L.held) && quiet;
return [{ json: { skip, step } }];`;

  const planReplyJs = `
${matchJs}
${flowJs}
const answers = ${JSON.stringify(answers)};
const g = $('Gate').first().json;
const L = $('Lookup').first().json;
const S = $('Save').first().json;
let a3 = null;
try { if ($('A3').isExecuted) { const j = $('A3').first().json; if (j && !j.error && j.priority) a3 = j; } } catch (e) {}
const found = a3 ? matchAnswers(g.text, a3.type, a3.priority) : [];
const plan = planReply({
  text: g.text, type: a3 && a3.type, priority: a3 && a3.priority, isQuestion: /[?؟]/.test(g.text),
  held: !!L.held, agentTexts: L.agent_texts || [], patient: L.patient || {}, answers, replies: ${JSON.stringify(config.replies)},
  prefix: ${JSON.stringify(config.clinic_prefix)}, found, now: new Date(),
});
return [{ json: { ...plan, conversation_id: S.conversation_id, patient_id: S.patient_id, event_id: S.event_id, request_id: a3 && a3.request_id || null, priority: a3 && a3.priority || null } }];`;

  const finishAiJs = `
${flowJs}
const process_debug = ${!!process.env.A2_DEBUG};
const plan = $('Plan reply').first().json;
const out = $json && !$json.error ? $json.output : null;
const fin = finishAi(plan, out);
if (process_debug && !fin.ai_used) fin.text = 'DBG ' + JSON.stringify($json).slice(0, 400);
return [{ json: fin }];`;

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
UPDATE conversations SET status = CASE WHEN (SELECT j->>'priority' FROM inp) IN ('P1','P2') OR (SELECT j->>'handoff' FROM inp) = 'true' OR (SELECT j->>'finalize' FROM inp) = 'true' THEN 'waiting_staff' ELSE status END
WHERE id = (SELECT NULLIF(j->>'conversation_id', '')::uuid FROM inp)
RETURNING id;`;

  const applySql = `
WITH inp AS (SELECT $1::jsonb AS j),
ev AS (UPDATE events SET triaged_at = now() FROM inp WHERE events.id = NULLIF(j->>'event_id', '')::uuid AND events.triaged_at IS NULL RETURNING events.id),
upd AS (
  UPDATE patients p SET
    first_name = COALESCE(NULLIF(j->'patch'->>'first_name', ''), p.first_name),
    last_name = COALESCE(NULLIF(j->'patch'->>'last_name', ''), p.last_name),
    date_of_birth = COALESCE(NULLIF(j->'patch'->>'dob', '')::date, p.date_of_birth),
    phone = CASE WHEN NULLIF(j->'patch'->>'phone', '') IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM patients o WHERE o.phone = j->'patch'->>'phone' AND o.id <> p.id)
                 THEN j->'patch'->>'phone' ELSE p.phone END
  FROM inp WHERE p.id = NULLIF(j->>'patient_id', '')::uuid RETURNING p.id
),
rq AS (
  UPDATE requests SET type = 'new_appointment', summary = left(j->>'summary', 200)
  FROM inp WHERE j->>'finalize' = 'true' AND requests.id = (
    SELECT r2.id FROM requests r2 WHERE r2.patient_id = NULLIF(j->>'patient_id', '')::uuid AND r2.status <> 'done'
      AND r2.created_at > now() - interval '6 hours' AND r2.type IN ('new_appointment', 'question', 'other')
    ORDER BY r2.created_at DESC LIMIT 1)
  RETURNING requests.id
),
rn AS (
  INSERT INTO requests (event_id, patient_id, type, priority, summary)
  SELECT NULLIF(j->>'event_id', '')::uuid, NULLIF(j->>'patient_id', '')::uuid, CASE WHEN j->>'finalize' = 'true' THEN 'new_appointment' ELSE 'other' END, 'P3',
         CASE WHEN j->>'finalize' = 'true' THEN left(j->>'summary', 200) ELSE 'بیمار نتوانست اطلاعات نوبت را کامل بنویسد؛ لطفاً تماس بگیرید' END
  FROM inp WHERE (j->>'finalize' = 'true' AND NOT EXISTS (SELECT 1 FROM rq)) OR j->>'handoff' = 'true'
  RETURNING id
),
cb AS (
  INSERT INTO callbacks (request_id, patient_id, phone, reason, priority, due_at)
  SELECT (SELECT id FROM (SELECT id FROM rq UNION ALL SELECT id FROM rn) z LIMIT 1), NULLIF(j->>'patient_id', '')::uuid,
         j->'patch'->>'phone', 'تماس برای ثبت نوبت (اینستاگرام)', 'P3', now() + interval '4 hours'
  FROM inp WHERE j->>'finalize' = 'true' AND coalesce(j->'patch'->>'phone', '') <> ''
  RETURNING id
)
SELECT (SELECT count(*) FROM upd) AS patients_updated, (SELECT count(*) FROM cb) AS callbacks_created;`;

  const aiSystem = flowSource().AI_SYSTEM;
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
    code('Parse', parse),
    postgres('Lookup', lookupSql, `={{ [ JSON.stringify({ conversation_id: $json.conversation_id }) ] }}`),
    code('Gate', gate),
    postgres('Save', saveSql, '={{ [ JSON.stringify($json) ] }}'),
    ifTrue('New message?', '={{ !!$json.event_id }}'),
    code('Flow state', flowState),
    ifTrue('Skip A3?', '={{ $json.skip }}'),
    { name: 'A3', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(), onError: 'continueRegularOutput',
      parameters: {
        method: 'POST', url: '__A3_URL__', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: `={{ JSON.stringify({ channel: 'instagram', text: $('Gate').first().json.text, language: 'fa', event_id: $('Save').first().json.event_id, patient_id: $('Save').first().json.patient_id, conversation_id: $('Save').first().json.conversation_id }) }}`,
        options: { timeout: 60000 },
      },
      credentials: { httpHeaderAuth: { id: '__A3_CREDENTIAL_ID__', name: config.a3_credential_name } } },
    code('Plan reply', planReplyJs),
    ifTrue('Needs AI?', '={{ $json.needs_ai }}'),
    { name: 'AI answer', type: '@n8n/n8n-nodes-langchain.agent', typeVersion: 1.7, position: pos(), onError: 'continueRegularOutput',
      parameters: { promptType: 'define', text: '={{ $json.ai_input }}', options: { systemMessage: aiSystem, maxIterations: 1 } } },
    { name: 'Groq model', type: '@n8n/n8n-nodes-langchain.lmChatGroq', typeVersion: 1, position: [x, 220],
      parameters: { model: config.ai_model, options: { temperature: 0.3, maxTokensToSample: 900 } },
      credentials: { groqApi: config.groq_credential } },
    code('Finish AI', finishAiJs),
    code('Ready', `return [{ json: $input.first().json }];`),
    postgres('Apply', applySql, `={{ [ JSON.stringify({ patient_id: $json.patient_id, event_id: $json.event_id, patch: $json.patch || {}, finalize: !!$json.finalize, handoff: !!$json.handoff, summary: $json.summary || '' }) ] }}`),
    ifTrue('Has reply?', `={{ !!$('Ready').first().json.text }}`),
    { name: 'Send reply', type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(), onError: 'continueRegularOutput',
      parameters: {
        method: 'POST',
        url: `={{ 'https://zernio.com/api/v1/inbox/conversations/' + encodeURIComponent($('Gate').first().json.conversation_id) + '/messages' }}`,
        authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
        sendBody: true, specifyBody: 'json',
        jsonBody: `={{ JSON.stringify({ accountId: '__ZERNIO_ACCOUNT_ID__', message: $('Ready').first().json.text }) }}`,
        options: { timeout: 15000 },
      },
      credentials: { httpHeaderAuth: { id: '__ZERNIO_CREDENTIAL_ID__', name: config.zernio_credential_name } } },
    postgres('Log reply', logSql, `={{ [ JSON.stringify({ conversation_id: $('Ready').first().json.conversation_id, text: $('Ready').first().json.text, priority: $('Ready').first().json.priority, handoff: !!$('Ready').first().json.handoff, finalize: !!$('Ready').first().json.finalize, external_id: ($json.data && $json.data.messageId) || '' }) ] }}`),
  ];

  const c = {};
  const link = (from, to, out = 0, type = 'main') => {
    c[from] = c[from] || {};
    c[from][type] = c[from][type] || [];
    while (c[from][type].length <= out) c[from][type].push([]);
    c[from][type][out].push({ node: to, type, index: 0 });
  };
  link('In', 'Verify signature');
  link('Verify signature', 'Signature OK?');
  link('Signature OK?', 'Accept', 0);
  link('Signature OK?', 'Reject', 1);
  link('Accept', 'Parse');
  link('Parse', 'Lookup');
  link('Lookup', 'Gate');
  link('Gate', 'Save');
  link('Save', 'New message?');
  link('New message?', 'Flow state', 0);
  link('Flow state', 'Skip A3?');
  link('Skip A3?', 'Plan reply', 0);
  link('Skip A3?', 'A3', 1);
  link('A3', 'Plan reply');
  link('Plan reply', 'Needs AI?');
  link('Needs AI?', 'AI answer', 0);
  link('Needs AI?', 'Ready', 1);
  link('AI answer', 'Finish AI');
  link('Finish AI', 'Ready');
  link('Groq model', 'AI answer', 0, 'ai_languageModel');
  link('Ready', 'Apply');
  link('Apply', 'Has reply?');
  link('Has reply?', 'Send reply', 0);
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
