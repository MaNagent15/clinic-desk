// Send one message to the live A3 workflow and see the triage.
// Usage:
//   node a3-triage/tests/try.mjs "متن پیام"                 → test only, nothing saved
//   node a3-triage/tests/try.mjs "متن پیام" --save          → saved: shows up in the queue
//   node a3-triage/tests/try.mjs "..." --phone +989999990107 --channel sms
// Needs in .env: A3_WEBHOOK_URL, A3_WEBHOOK_SECRET.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(readFileSync(join(here, '..', '..', '.env'), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const config = JSON.parse(readFileSync(join(here, '..', 'workflow', 'config.json'), 'utf8'));

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : null; };
const text = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--save'));
if (!text) { console.log('Usage: node a3-triage/tests/try.mjs "message" [--save] [--phone +98...] [--channel instagram]'); process.exit(1); }

const body = { channel: opt('channel') || 'instagram', text, dry_run: !args.includes('--save') };
if (opt('phone')) body.phone = opt('phone');
const res = await fetch(env.A3_WEBHOOK_URL, { method: 'POST',
  headers: { 'content-type': 'application/json', [config.webhook_header]: env.A3_WEBHOOK_SECRET }, body: JSON.stringify(body) });
const r = await res.json();
console.log(`
Priority:  ${r.priority}
Type:      ${r.type}
Summary:   ${r.summary}
Red flags: ${(r.red_flags || []).join(', ') || '-'}   (keyword rules: ${(r.rule_hits || []).join(', ') || '-'})
Flags:     ${(r.flags || []).join(', ') || '-'}
Missing:   ${(r.missing || []).join(', ') || '-'}
Reply:     ${r.suggested_reply || '-'}
Model:     ${r.llm_used || 'none (rules only)'}   ${r.elapsed_ms} ms
Saved:     ${r.saved ? JSON.stringify(r.saved) : 'no (test only)'}`);
