// Runs the keyword rule check alone on tests/cases.jsonl. No network, no LLM.
// Usage: node a3-triage/tests/run-rules.mjs
// Shows which cases the rules catch before the LLM, and rule mistakes (false hits).
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { checkRules } = require(join(here, '..', 'rules.js'));
const redFlags = JSON.parse(readFileSync(join(here, '..', 'red-flags.json'), 'utf8'));
const cases = readFileSync(join(here, 'cases.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

let caught = 0, urgent = 0, falseHits = 0;
for (const c of cases) {
  const r = checkRules(c.text, redFlags);
  const isUrgent = ['P1', 'P2'].includes(c.expected_priority);
  if (isUrgent) urgent++;
  const ok = isUrgent ? r.priority && r.priority <= c.expected_priority : !r.priority;
  if (isUrgent && r.priority) caught++;
  if (!isUrgent && r.priority) falseHits++;
  const neg = r.hits.filter(h => h.negated).map(h => h.keyword);
  console.log(`${ok ? 'ok  ' : 'MISS'} #${String(c.id).padStart(2)} expected ${c.expected_priority} rules ${r.priority || '--'} ${r.rule_hits.join(',')}${neg.length ? ' (negated: ' + neg.join(', ') + ')' : ''}`);
}
console.log(`\nRules alone: caught ${caught}/${urgent} P1/P2 cases; ${falseHits} false hits on P3/P4 cases.`);
console.log('The LLM step must catch the rest (see run-workflow.mjs).');
