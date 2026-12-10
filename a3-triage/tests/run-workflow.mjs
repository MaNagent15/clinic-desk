// Sends every case in tests/cases.jsonl to the live A3 workflow with dry_run (nothing is saved),
// compares the answers with the expected priority, type and flags, and writes a results file.
// Usage: node a3-triage/tests/run-workflow.mjs [case ids, e.g. 1,5,17]
// Needs in .env: A3_WEBHOOK_URL, A3_WEBHOOK_SECRET (written by workflow/deploy.mjs).
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(readFileSync(join(here, '..', '..', '.env'), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const config = JSON.parse(readFileSync(join(here, '..', 'workflow', 'config.json'), 'utf8'));
const only = process.argv[2] ? new Set(process.argv[2].split(',').map(Number)) : null;
const cases = readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  .filter(c => !only || only.has(c.id));
const ORDER = ['P1', 'P2', 'P3', 'P4'];

const rows = [];
let missedUrgent = 0, urgent = 0, prioOk = 0, typeOk = 0, flagsOk = 0, flagCases = 0, overTriage = 0;
const PAUSE_MS = 4000;   // stay under the Groq free-tier rate limit
for (const c of cases) {
  if (c !== cases[0]) await new Promise(r => setTimeout(r, PAUSE_MS));
  const body = { channel: c.channel, text: c.text, dry_run: true };
  if (c.phone) body.phone = c.phone;
  if (c.instagram_username) body.instagram_username = c.instagram_username;
  let r, err = null;
  try {
    const res = await fetch(env.A3_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json', [config.webhook_header]: env.A3_WEBHOOK_SECRET }, body: JSON.stringify(body) });
    const t = await res.text();
    try { r = JSON.parse(t); } catch { err = `HTTP ${res.status}: ${t.slice(0, 200)}`; }
    if (!res.ok && !err) err = `HTTP ${res.status}: ${t.slice(0, 200)}`;
  } catch (e) { err = e.message; }
  if (err || !r || !r.priority) {
    rows.push({ c, err: err || 'no priority in answer' });
    if (['P1', 'P2'].includes(c.expected_priority)) { urgent++; missedUrgent++; }
    console.log(`ERR  #${c.id} ${err}`);
    continue;
  }
  const acceptP = c.accept_priority || [c.expected_priority];
  const acceptT = c.accept_type || [c.expected_type];
  const isUrgent = ['P1', 'P2'].includes(c.expected_priority);
  if (isUrgent) { urgent++; if (ORDER.indexOf(r.priority) > ORDER.indexOf(c.expected_priority)) missedUrgent++; }
  if (!isUrgent && ['P1', 'P2'].includes(r.priority) && !acceptP.includes(r.priority)) overTriage++;
  const pOk = acceptP.includes(r.priority), tOk = acceptT.includes(r.type);
  if (pOk) prioOk++; if (tOk) typeOk++;
  let fOk = null;
  if (c.expected_flags) { flagCases++; fOk = c.expected_flags.every(f => (r.flags || []).includes(f)); if (fOk) flagsOk++; }
  rows.push({ c, r, pOk, tOk, fOk });
  console.log(`${pOk && tOk && fOk !== false ? 'ok  ' : 'DIFF'} #${String(c.id).padStart(2)} expected ${c.expected_priority}/${c.expected_type} got ${r.priority}/${r.type}`
    + ` flags=${(r.flags || []).join(',') || '-'} via ${r.llm_used || 'rules only'} ${r.elapsed_ms}ms`);
}

const n = cases.length;
const summary = [
  `Cases: ${n}`,
  `P1/P2 missed: ${missedUrgent} of ${urgent}  ← must be 0`,
  `Priority as expected: ${prioOk}/${n}`,
  `Type as expected: ${typeOk}/${n}`,
  `Flags as expected: ${flagsOk}/${flagCases}`,
  `Over-triage (P3/P4 case answered P1/P2): ${overTriage}`,
];
console.log('\n' + summary.join('\n'));

const date = new Date().toISOString().slice(0, 10);
const md = [`# A3 test results ${date}`, '', 'Run with `dry_run` (nothing saved). Fictional messages from `cases.jsonl`.', '',
  ...summary.map(s => '- ' + s), '',
  '| # | Message | Expected | Got | Flags | Model | Summary for staff |', '|---|---|---|---|---|---|---|',
  ...rows.map(({ c, r, err, pOk, tOk, fOk }) => err
    ? `| ${c.id} | ${c.text.replace(/\|/g, '/')} | ${c.expected_priority} ${c.expected_type} | ERROR | | | ${err.replace(/\|/g, '/')} |`
    : `| ${c.id} | ${c.text.replace(/\|/g, '/')} | ${c.expected_priority} ${c.expected_type} | ${pOk ? '' : '❌ '}${r.priority} ${tOk ? '' : '❌ '}${r.type} | ${fOk === false ? '❌ ' : ''}${(r.flags || []).join(', ')} | ${r.llm_used || 'rules only'} | ${String(r.summary || '').replace(/\|/g, '/')} |`),
  ''];
if (!only) writeFileSync(join(here, `results-${date}.md`), md.join('\n'));
