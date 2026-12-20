// Moves the demo database to today. Usage: node database/demo/refresh.mjs
// Runs refresh.sql + seed/03_slots.sql + seed/04_activity.sql + seed/05_patient_files.sql in one transaction, then checks.sql.
// Needs DATABASE_URL in .env. Refuses any database other than clinic_demo.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from '../../panel/node_modules/pg/lib/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFileSync(join(here, p), 'utf8');
const env = Object.fromEntries(read('../../.env').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

export const refreshSql = () => [read('refresh.sql'), read('../seed/03_slots.sql'), read('../seed/04_activity.sql'), read('../seed/05_patient_files.sql')].join('\n');

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const db = new pg.Client({ connectionString: env.DATABASE_URL });
  await db.connect();
  const t = Date.now();
  try {
    await db.query('BEGIN');
    await db.query(refreshSql());
    await db.query('COMMIT');
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    console.error('refresh failed, nothing changed:', e.message);
    process.exit(1);
  }
  console.log('demo moved to today in', Date.now() - t, 'ms');
  const notices = [];
  db.on('notice', n => notices.push(n.message));
  await db.query(read('../checks.sql'));
  console.log('checks:', notices.at(-1) || '(no notice)');
  const r = (await db.query(`SELECT (SELECT count(*) FROM requests WHERE status <> 'done') AS open_requests,
    (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE s.starts_at > now()) AS future_appointments,
    (SELECT count(*) FROM appointments WHERE status = 'proposed') AS proposed,
    (SELECT count(*) FROM patients) AS patients`)).rows[0];
  console.log(r);
  await db.end();
}
