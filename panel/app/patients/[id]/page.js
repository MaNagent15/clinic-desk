import { notFound } from 'next/navigation';
import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { dateTime, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, APPT_TYPE_LABEL, APPT_STATUS_LABEL } from '@/lib/format.js';
import { PageHead, fullName, igName } from '../../ui.js';

export const dynamic = 'force-dynamic';

const day = d => (d ? new Date(d).toLocaleDateString('fa-IR-u-ca-persian') : '—');

export default async function PatientPage({ params }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { rows: [p] } = await db.query('SELECT * FROM patients WHERE id = $1', [id]);
  if (!p) notFound();
  const [{ rows: requests }, { rows: appts }, { rows: care }] = await Promise.all([
    db.query(`SELECT r.id, r.priority, r.type, r.status, r.summary, r.created_at, e.channel FROM requests r JOIN events e ON e.id = r.event_id WHERE r.patient_id = $1 ORDER BY r.created_at DESC`, [id]),
    db.query(`SELECT a.type, a.status, sl.starts_at, coalesce(st.name_fa, st.name) AS provider FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id WHERE a.patient_id = $1 ORDER BY sl.starts_at DESC`, [id]),
    db.query(`SELECT coalesce(pr.name_fa, pr.name) AS name, pc.surgery_date, coalesce((SELECT cs.stage_fa FROM care_plan_steps cs WHERE cs.stage = pc.current_stage AND cs.stage_fa IS NOT NULL LIMIT 1), pc.current_stage) AS current_stage, coalesce(st.name_fa, st.name) AS surgeon FROM patient_care pc JOIN procedures pr ON pr.id = pc.procedure_id LEFT JOIN staff st ON st.id = pc.surgeon_id WHERE pc.patient_id = $1 ORDER BY pc.surgery_date DESC`, [id]),
  ]);
  return (
    <>
      <p className="small"><a href="/patients">← بیماران</a></p>
      <PageHead icon="👤" tone="purple" title={fullName(p)} sub={`تلفن: ${p.phone || '—'} · تولد: ${day(p.date_of_birth)} · اینستاگرام: ${p.instagram_username ? igName(p.instagram_username) : '—'}`} />
      <div className="grid">
        <div className="card">
          <h2>درخواست‌ها و پیام‌ها</h2>
          {requests.length === 0 && <p className="muted">چیزی ثبت نشده.</p>}
          {requests.map(r => (
            <a key={r.id} className={'item' + (r.priority === 'P1' ? ' p1' : r.priority === 'P2' ? ' p2' : '')} href={`/requests/${r.id}`}>
              <span className="main">
                <span className={'badge ' + r.priority}>{PRIORITY_LABEL[r.priority]}</span> <span className="small muted">{TYPE_LABEL[r.type]} · {CHANNEL_LABEL[r.channel]} · {STATUS_LABEL[r.status]}</span>
                <div className="what">{r.summary}</div>
              </span>
              <span className="side-info">{dateTime(r.created_at)}</span>
            </a>
          ))}
        </div>
        <div>
          <div className="card">
            <h2>جراحی و پیگیری</h2>
            {care.length === 0 && <p className="muted">جراحی ثبت نشده.</p>}
            {care.map(c => <p key={c.name + c.surgery_date} className="small">{c.name} · {day(c.surgery_date)} · {c.surgeon || '—'} · {c.current_stage || '—'}</p>)}
          </div>
          <div className="card">
            <h2>نوبت‌ها</h2>
            {appts.length === 0 && <p className="muted">نوبتی نیست.</p>}
            {appts.map((a, i) => <div key={i} className={'slot ' + a.status}><span className="t">{dateTime(a.starts_at)}</span><span className="small">{a.provider} · {APPT_TYPE_LABEL[a.type]} · {APPT_STATUS_LABEL[a.status]}</span></div>)}
          </div>
        </div>
      </div>
    </>
  );
}
