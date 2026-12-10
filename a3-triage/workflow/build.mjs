// Builds the n8n workflow JSON for A3 from config.json, prompt.md, rules.js and red-flags.json.
// Usage: node a3-triage/workflow/build.mjs   → writes a3-triage/workflow/a3-triage.json
// No secrets go into the output: credentials are referenced by n8n id and name only.
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const a3 = join(here, '..');
const read = p => readFileSync(join(a3, p), 'utf8');

export function buildWorkflow() {
  const config = JSON.parse(read('workflow/config.json'));
  const redFlags = JSON.parse(read('red-flags.json'));
  const prompt = read('prompt.md');
  const rulesJs = read('rules.js').replace(/^if \(typeof module.*$/m, '');

  const TYPES = ['new_appointment', 'reschedule', 'cancel', 'question', 'post_op', 'complaint', 'urgent', 'other'];
  const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];
  const FLAG_IDS = redFlags.rules.map(r => r.id);
  const RULE_PRIORITY = Object.fromEntries(redFlags.rules.map(r => [r.id, r.priority]));
  const MISSING = ['name', 'date_of_birth', 'phone', 'reason', 'preferred_time', 'body_part'];

  const schema = {
    type: 'object', additionalProperties: false,
    required: ['type', 'priority', 'red_flags', 'summary', 'missing', 'suggested_reply',
               'mentions_recent_surgery', 'contradicts_history', 'contradiction_note', 'confidence'],
    properties: {
      type: { type: 'string', enum: TYPES },
      priority: { type: 'string', enum: PRIORITIES },
      red_flags: { type: 'array', items: { type: 'string', enum: FLAG_IDS } },
      summary: { type: 'string' },
      missing: { type: 'array', items: { type: 'string', enum: MISSING } },
      suggested_reply: { type: ['string', 'null'] },
      mentions_recent_surgery: { type: 'boolean' },
      contradicts_history: { type: 'boolean' },
      contradiction_note: { type: ['string', 'null'] },
      confidence: { type: 'number' },
    },
  };
  const systemPrompt = prompt + '\n## JSON schema of your answer\n\n' + JSON.stringify(schema);

  // ---------- Code node sources ----------

  const checkInput = `
const b = $json.body || {};
const CHANNELS = ['phone', 'instagram', 'web', 'sms', 'followup'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if (!CHANNELS.includes(b.channel)) throw new Error('channel must be one of: ' + CHANNELS.join(', '));
if (!b.text && !b.event_id) throw new Error('text or event_id is required');
for (const k of ['patient_id', 'event_id', 'conversation_id']) {
  if (b[k] && !UUID.test(b[k])) throw new Error(k + ' must be a UUID');
}
return [{ json: {
  channel: b.channel,
  text: b.text ? String(b.text).slice(0, 4000) : null,
  language: ['fa', 'en'].includes(b.language) ? b.language : null,
  phone: b.phone || null,
  instagram_username: b.instagram_username || null,
  patient_id: b.patient_id || null,
  event_id: b.event_id || null,
  conversation_id: b.conversation_id || null,
  source_ref: b.source_ref || null,
  dry_run: b.dry_run === true,
  started_at: Date.now(),
} }];`;

  const analyse = `
const RED_FLAGS = ${JSON.stringify(redFlags)};
const SYSTEM_PROMPT = ${JSON.stringify(systemPrompt)};
const SCHEMA = ${JSON.stringify(schema)};
const PROVIDERS = ${JSON.stringify(config.providers.map(p => ({ name: p.name, model: p.model, response_format: p.response_format })))};
${rulesJs}
const input = $('Check input').first().json;
const ctx = $('Context').first().json;
const text = input.text || (ctx.event && ctx.event.text) || '';
const language = input.language || (ctx.event && ctx.event.language) || (/[\\u0600-\\u06FF]/.test(text) ? 'fa' : 'en');
const rules = checkRules(text, RED_FLAGS);
const p = ctx.patient;
const context = {
  patient: p ? { known: true, first_name: p.first_name, language: p.language, matched_by: p.matched_by } : { known: false },
  active_care: ctx.care || [],
  recent_checkin_answers: ctx.recent_answers || [],
  recent_requests: ctx.recent_requests || [],
  today: new Date().toISOString().slice(0, 10),
};
const user = JSON.stringify({ channel: input.channel, language, message: text, clinic_database: context }, null, 1);
const messages = [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: user }];
const requests = {};
for (const pr of PROVIDERS) {
  requests[pr.name] = {
    model: pr.model, messages, temperature: 0, max_tokens: 1200,
    response_format: pr.response_format === 'schema'
      ? { type: 'json_schema', json_schema: { name: 'triage', strict: true, schema: SCHEMA } }
      : { type: 'json_object' },
  };
}
return [{ json: { text, language, rules, requests } }];`;

  const pick = name => `
const r = $input.first().json || {};
const TYPES = ${JSON.stringify(TYPES)};
const PRIORITIES = ${JSON.stringify(PRIORITIES)};
let llm = null, error = null;
const content = r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content;
if (r.error) error = (typeof r.error === 'string' ? r.error : (r.error.message || JSON.stringify(r.error))).slice(0, 300);
if (content) {
  try { llm = JSON.parse(String(content).trim().replace(/^\`\`\`(?:json)?\\s*/, '').replace(/\`\`\`\\s*$/, '')); }
  catch (e) { error = 'invalid JSON from the model'; }
} else if (!error) error = 'empty answer';
if (llm && (!TYPES.includes(llm.type) || !PRIORITIES.includes(llm.priority))) { error = 'answer outside the allowed values'; llm = null; }
return [{ json: { ok: !!llm, provider: ${JSON.stringify(name)}, model: r.model || null, llm, error } }];`;

  const decide = `
const RULE_PRIORITY = ${JSON.stringify(RULE_PRIORITY)};
const MISSING = ${JSON.stringify(MISSING)};
const ORDER = ['P1', 'P2', 'P3', 'P4'];
const higher = (a, b) => !a ? b : !b ? a : (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);
const I = $('Check input').first().json;
const C = $('Context').first().json;
const A = $('Analyse').first().json;
const pick = $input.first().json;
const attempts = [];
for (const n of ${JSON.stringify(config.providers.map(p => 'Pick ' + p.name))}) {
  try { if ($(n).isExecuted) { const j = $(n).first().json; attempts.push({ provider: j.provider, model: j.model, ok: j.ok, error: j.error }); } } catch (e) {}
}
const llm = pick.ok ? pick.llm : null;

// Priority: the most urgent of rules, model priority and model red flags. Without a model: at least P3.
let priority = A.rules.priority;
if (llm) {
  priority = higher(priority, llm.priority);
  for (const id of llm.red_flags || []) priority = higher(priority, RULE_PRIORITY[id]);
} else {
  priority = higher(priority, 'P3');
}
const red_flags = [...new Set([...A.rules.rule_hits, ...((llm && llm.red_flags) || [])])].filter(id => RULE_PRIORITY[id]);
let type = llm ? llm.type : 'other';
if (priority === 'P1') type = 'urgent';

// Flags for staff (docs/priority-rules.md). Never change the priority.
const p = C.patient;
const flags = [];
if (!p) flags.push('new_patient');
else {
  if (I.phone && p.phone && I.phone !== p.phone) flags.push('identity_unverified');
  if (llm && llm.mentions_recent_surgery && !(C.care && C.care.length)) flags.push('no_surgery_on_record');
  if (llm && llm.contradicts_history) flags.push('contradicts_history');
  if ((C.downgrades_90d || 0) >= 2) flags.push('repeat_downgrades');
}

const fa = A.language === 'fa';
const FIXED = {
  P1: fa ? 'لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید. همین الان به تیم درمان خبر می‌دهم.'
         : 'Please call 115 now. I am letting the team know right now.',
  P2: fa ? 'ممنون که خبر دادید. همین الان به تیم درمان خبر می‌دهم و به‌زودی با شما تماس می‌گیرند.'
         : 'Thank you for telling us. I am letting the team know right now, and someone will contact you soon.',
};
let summary = llm ? String(llm.summary || '') : '⚠ بررسی خودکار انجام نشد: ' + A.text.slice(0, 100);
if (llm && llm.contradicts_history && llm.contradiction_note) summary += ' | تناقض: ' + llm.contradiction_note;

return [{ json: {
  event_id: I.event_id || (C.event && C.event.id) || null,
  patient_id: p ? p.id : null,
  channel: I.channel,
  language: A.language,
  type,
  priority,
  red_flags,
  rule_hits: A.rules.rule_hits,
  flags,
  summary: summary.slice(0, 200),
  missing: llm ? (llm.missing || []).filter(m => MISSING.includes(m))
    .filter(m => !(m === 'phone' && (I.phone || (p && p.phone))))
    .filter(m => !(['name', 'date_of_birth'].includes(m) && p)) : [],
  suggested_reply: FIXED[priority] || (llm ? llm.suggested_reply : null),
  model_confidence: llm && typeof llm.confidence === 'number' ? Math.max(0, Math.min(1, Math.round(llm.confidence * 100) / 100)) : null,
  llm_used: llm ? pick.provider + ' · ' + (pick.model || '') : null,
  attempts,
  dry_run: I.dry_run,
} }];`;

  const result = `
const d = $('Decide').first().json;
let saved = null;
try { if ($('Save').isExecuted) { const s = $('Save').first().json; saved = s && s.request_id ? s : { duplicate: true }; } } catch (e) {}
return [{ json: { ...d, saved, elapsed_ms: Date.now() - $('Check input').first().json.started_at } }];`;

  // ---------- SQL ----------

  const contextSql = `
WITH inp AS (SELECT $1::jsonb AS j),
ev AS (SELECT e.* FROM events e, inp WHERE e.id = NULLIF(j->>'event_id', '')::uuid),
pt AS (
  SELECT p.*,
         CASE WHEN p.id = coalesce(NULLIF(j->>'patient_id', '')::uuid, (SELECT patient_id FROM ev)) THEN 'patient_id'
              WHEN p.phone = j->>'phone' THEN 'phone'
              ELSE 'instagram' END AS matched_by
  FROM patients p, inp
  WHERE p.id = coalesce(NULLIF(j->>'patient_id', '')::uuid, (SELECT patient_id FROM ev))
     OR (coalesce(j->>'phone', '') <> '' AND p.phone = j->>'phone')
     OR (coalesce(j->>'instagram_username', '') <> '' AND p.instagram_username = j->>'instagram_username')
  ORDER BY (p.id = coalesce(NULLIF(j->>'patient_id', '')::uuid, (SELECT patient_id FROM ev))) DESC NULLS LAST,
           (p.phone = j->>'phone') DESC NULLS LAST
  LIMIT 1
)
SELECT
  (SELECT count(*) > 0 FROM events e, inp
    WHERE coalesce(j->>'source_ref', '') <> '' AND e.channel = j->>'channel' AND e.source_ref = j->>'source_ref'
      AND NULLIF(j->>'event_id', '') IS NULL) AS duplicate,
  (SELECT jsonb_build_object('id', id, 'text', text, 'language', language, 'patient_id', patient_id) FROM ev) AS event,
  (SELECT jsonb_build_object('id', id, 'first_name', first_name, 'phone', phone, 'language', language, 'matched_by', matched_by) FROM pt) AS patient,
  (SELECT jsonb_agg(jsonb_build_object('procedure', pc.procedure_id, 'days_since_surgery', (now() AT TIME ZONE 'Asia/Tehran')::date - pc.surgery_date,
                                       'status', pc.status, 'stage', pc.current_stage))
     FROM patient_care pc JOIN pt ON pc.patient_id = pt.id
    WHERE pc.status <> 'completed' OR pc.surgery_date > current_date - 90) AS care,
  (SELECT jsonb_agg(x) FROM (
     SELECT cs.day AS care_day, to_char(c.answered_at AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS answered_on, c.answers
     FROM checkins c JOIN care_plan_steps cs ON cs.id = c.step_id
     JOIN patient_care pc ON pc.id = c.patient_care_id JOIN pt ON pc.patient_id = pt.id
     WHERE c.answered_at IS NOT NULL ORDER BY c.answered_at DESC LIMIT 3) x) AS recent_answers,
  (SELECT jsonb_agg(x) FROM (
     SELECT to_char(r.created_at AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS on_date, r.priority, r.type, r.summary
     FROM requests r JOIN pt ON r.patient_id = pt.id ORDER BY r.created_at DESC LIMIT 3) x) AS recent_requests,
  (SELECT d.downgrades_90d FROM patient_downgrades d JOIN pt ON d.patient_id = pt.id) AS downgrades_90d;`;

  const saveSql = `
WITH inp AS (SELECT $1::jsonb AS j),
ev_new AS (
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  SELECT j->>'channel', 'incoming', NULLIF(j->>'patient_id', '')::uuid, NULLIF(j->>'conversation_id', '')::uuid,
         j->>'text', j->>'language', NULLIF(j->>'source_ref', ''), now(), now()
  FROM inp WHERE NULLIF(j->>'event_id', '') IS NULL
  ON CONFLICT (channel, source_ref) DO NOTHING
  RETURNING id
),
ev_old AS (
  UPDATE events SET triaged_at = now(), patient_id = coalesce(events.patient_id, NULLIF(j->>'patient_id', '')::uuid)
  FROM inp WHERE events.id = NULLIF(j->>'event_id', '')::uuid
  RETURNING events.id
),
ev AS (SELECT id FROM ev_new UNION ALL SELECT id FROM ev_old)
INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, flags, summary, missing, suggested_reply, model_confidence)
SELECT ev.id, NULLIF(j->>'patient_id', '')::uuid, j->>'type', j->>'priority',
       ARRAY(SELECT jsonb_array_elements_text(j->'red_flags')),
       ARRAY(SELECT jsonb_array_elements_text(j->'rule_hits')),
       ARRAY(SELECT jsonb_array_elements_text(j->'flags')),
       j->>'summary',
       ARRAY(SELECT jsonb_array_elements_text(j->'missing')),
       j->>'suggested_reply',
       (j->>'model_confidence')::numeric
FROM ev, inp
RETURNING id AS request_id, event_id;`;

  // ---------- Nodes ----------

  const pg = config.postgres_credential;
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
  const postgres = (name, sql, paramExpr) => ({
    name, type: 'n8n-nodes-base.postgres', typeVersion: 2.5, position: pos(),
    alwaysOutputData: true,
    parameters: { operation: 'executeQuery', query: sql.trim(), options: { queryReplacement: paramExpr } },
    credentials: { postgres: pg },
  });

  const nodes = [
    { name: 'In', type: 'n8n-nodes-base.webhook', typeVersion: 2, position: [0, 0], webhookId: config.webhook_id,
      parameters: { httpMethod: 'POST', path: config.webhook_path, authentication: 'headerAuth', responseMode: 'responseNode', options: {} },
      credentials: { httpHeaderAuth: { id: '__WEBHOOK_CREDENTIAL_ID__', name: config.webhook_credential_name } } },
    code('Check input', checkInput),
    postgres('Context', contextSql, '={{ [ JSON.stringify($json) ] }}'),
    ifTrue('Duplicate?', '={{ $json.duplicate }}'),
    code('Duplicate', `return [{ json: { duplicate: true, message: 'This event was already received (same channel and source_ref).' } }];`, -200),
    code('Analyse', analyse),
  ];
  for (const p of config.providers) {
    nodes.push({
      name: p.name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, position: pos(),
      onError: 'continueRegularOutput',
      parameters: {
        method: 'POST', url: p.url,
        authentication: 'predefinedCredentialType', nodeCredentialType: p.credential_type,
        sendBody: true, specifyBody: 'json',
        jsonBody: `={{ JSON.stringify($('Analyse').first().json.requests[${JSON.stringify(p.name)}]) }}`,
        options: { timeout: 45000 },
      },
      credentials: { [p.credential_type]: p.credential },
    });
    nodes.push(code('Pick ' + p.name, pick(p.name)));
    nodes.push(ifTrue('OK ' + p.name + '?', '={{ $json.ok }}'));
  }
  nodes.pop(); // the last provider goes to Decide either way
  nodes.push(code('Decide', decide));
  nodes.push(ifTrue('Save?', '={{ !$json.dry_run }}'));
  nodes.push(postgres('Save', saveSql, `={{ [ JSON.stringify({ ...$json, text: $('Analyse').first().json.text, source_ref: $('Check input').first().json.source_ref, conversation_id: $('Check input').first().json.conversation_id }) ] }}`));
  nodes.push(code('Result', result));
  nodes.push({ name: 'Respond', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: pos(),
    parameters: { respondWith: 'json', responseBody: '={{ JSON.stringify($json) }}', options: {} } });

  // ---------- Connections ----------

  const c = {};
  const link = (from, to, out = 0) => {
    c[from] = c[from] || { main: [] };
    while (c[from].main.length <= out) c[from].main.push([]);
    c[from].main[out].push({ node: to, type: 'main', index: 0 });
  };
  link('In', 'Check input');
  link('Check input', 'Context');
  link('Context', 'Duplicate?');
  link('Duplicate?', 'Duplicate', 0);
  link('Duplicate?', 'Analyse', 1);
  link('Duplicate', 'Respond');
  const P = config.providers.map(p => p.name);
  link('Analyse', P[0]);
  P.forEach((name, i) => {
    link(name, 'Pick ' + name);
    if (i < P.length - 1) {
      link('Pick ' + name, 'OK ' + name + '?');
      link('OK ' + name + '?', 'Decide', 0);
      link('OK ' + name + '?', P[i + 1], 1);
    } else {
      link('Pick ' + name, 'Decide');
    }
  });
  link('Decide', 'Save?');
  link('Save?', 'Save', 0);
  link('Save?', 'Result', 1);
  link('Save', 'Result');
  link('Result', 'Respond');

  return { name: config.workflow_name, nodes, connections: c, settings: { executionOrder: 'v1' } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const wf = buildWorkflow();
  writeFileSync(join(here, 'a3-triage.json'), JSON.stringify(wf, null, 2) + '\n');
  console.log('wrote a3-triage/workflow/a3-triage.json:', wf.nodes.length, 'nodes');
}
