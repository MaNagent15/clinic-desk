import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { faNum } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName } from '../ui.js';

export const dynamic = 'force-dynamic';

const STATE = { on_track: ['روند عادی', 'okb'], needs_attention: ['نیاز به توجه', 'P2'], urgent: ['فوری', 'P1'], completed: ['تمام شده', 'P4'] };
const DAYS = [1, 3, 7, 14, 30];

export default async function FollowupPage() {
  await requireStaff();
  const { rows } = await db.query(`
    SELECT pc.id, pc.patient_id, pc.status, coalesce((SELECT cs.stage_fa FROM care_plan_steps cs WHERE cs.stage = pc.current_stage AND cs.stage_fa IS NOT NULL LIMIT 1), pc.current_stage) AS current_stage, coalesce(pr.name_fa, pr.name) AS name, p.first_name, p.last_name,
           (current_date - pc.surgery_date) AS since,
           (SELECT count(*) FROM checkins c WHERE c.patient_care_id = pc.id AND c.answered_at IS NOT NULL) AS answered
    FROM patient_care pc JOIN patients p ON p.id = pc.patient_id JOIN procedures pr ON pr.id = pc.procedure_id
    ORDER BY array_position(ARRAY['urgent','needs_attention','on_track','completed'], pc.status), pc.surgery_date DESC`);
  return (
    <>
      <PageHead icon="activity" tone="orange" title="پیگیری بعد از عمل" sub="بیمارانی که عمل کرده‌اند، به ترتیب نیاز. دایره‌ی پررنگ یعنی آن روز از عمل گذشته است." />
      {rows.length === 0 && <Empty>بیمار تحت پیگیری نداریم.</Empty>}
      {rows.map(c => {
        const [label, cls] = STATE[c.status];
        return (
          <a key={c.id} className={'item' + (c.status === 'urgent' ? ' p1' : c.status === 'needs_attention' ? ' p2' : '')} href={`/patients/${c.patient_id}`}>
            <Avatar name={c.first_name} />
            <span className="main">
              <b>{fullName(c)}</b> <span className={'badge ' + cls}>{label}</span>
              <div className="small muted">{c.name} · {faNum(c.since)} روز بعد از عمل · {faNum(c.answered)} پاسخ پیگیری{c.current_stage && ` · ${c.current_stage}`}</div>
              <div className="steps">{DAYS.map(d => <span key={d} className={c.since >= d ? 'done' : ''}>روز {faNum(d)}</span>)}</div>
            </span>
          </a>
        );
      })}
    </>
  );
}
