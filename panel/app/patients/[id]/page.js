import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { dateTime, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, APPT_TYPE_LABEL, APPT_STATUS_LABEL } from '@/lib/format.js';
import { PageHead, fullName, igName } from '../../ui.js';
import { INTAKE_FIELDS, DOC_KINDS, completion, sizeText } from '@/lib/intake.js';
import { createUploadLink, revokeUploadLink, reviewDocument, reviewIntake } from '@/lib/actions.js';
import CopyLink from '../../CopyLink.js';

export const dynamic = 'force-dynamic';

const day = d => (d ? new Date(d).toLocaleDateString('fa-IR-u-ca-persian') : '—');

export default async function PatientPage({ params }) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { rows: [p] } = await db.query('SELECT * FROM patients WHERE id = $1', [id]);
  if (!p) notFound();
  const [{ rows: requests }, { rows: appts }, { rows: care }, { rows: [intake] }, { rows: docs }, { rows: [link] }, { rows: filelog }] = await Promise.all([
    db.query(`SELECT r.id, r.priority, r.type, r.status, r.summary, r.created_at, e.channel FROM requests r JOIN events e ON e.id = r.event_id WHERE r.patient_id = $1 ORDER BY r.created_at DESC`, [id]),
    db.query(`SELECT a.type, a.status, sl.starts_at, coalesce(st.name_fa, st.name) AS provider FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id WHERE a.patient_id = $1 ORDER BY sl.starts_at DESC`, [id]),
    db.query(`SELECT coalesce(pr.name_fa, pr.name) AS name, pc.surgery_date, coalesce((SELECT cs.stage_fa FROM care_plan_steps cs WHERE cs.stage = pc.current_stage AND cs.stage_fa IS NOT NULL LIMIT 1), pc.current_stage) AS current_stage, coalesce(st.name_fa, st.name) AS surgeon FROM patient_care pc JOIN procedures pr ON pr.id = pc.procedure_id LEFT JOIN staff st ON st.id = pc.surgeon_id WHERE pc.patient_id = $1 ORDER BY pc.surgery_date DESC`, [id]),
    db.query(`SELECT i.*, coalesce(s.name_fa, s.name) AS reviewer FROM patient_intake i LEFT JOIN staff s ON s.id = i.reviewed_by WHERE i.patient_id = $1`, [id]),
    db.query(`SELECT d.id, d.kind, d.note, d.filename, d.mime, d.size_bytes, d.uploaded_at, d.reviewed_at, coalesce(s.name_fa, s.name) AS reviewer FROM patient_documents d LEFT JOIN staff s ON s.id = d.reviewed_by WHERE d.patient_id = $1 ORDER BY d.uploaded_at`, [id]),
    db.query(`SELECT token, expires_at FROM patient_upload_links WHERE patient_id = $1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`, [id]),
    db.query(`SELECT l.action, l.actor, l.at, coalesce(s.name_fa, s.name) AS who, l.document_id FROM document_log l LEFT JOIN staff s ON s.id = l.staff_id WHERE l.patient_id = $1 ORDER BY l.at DESC LIMIT 8`, [id]),
  ]);
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') || 'http'}://${h.get('x-forwarded-host') || h.get('host')}`;
  const c = completion(intake, docs.length);
  const LOG = { upload: 'فایل فرستاد', view: 'فایل را دید', review: 'فایل را بررسی کرد', delete: 'فایل را حذف کرد', link_created: 'لینک ساخت', intake_saved: 'فرم را ذخیره کرد' };
  return (
    <>
      <p className="small"><a href="/patients">← بیماران</a></p>
      <PageHead icon="user" tone="purple" title={fullName(p)} sub={`تلفن: ${p.phone || '—'} · تولد: ${day(p.date_of_birth)} · اینستاگرام: ${p.instagram_username ? igName(p.instagram_username) : '—'}`} />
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
          <div className="card file-card">
            <h2>پرونده‌ی اولیه</h2>
            <b>{c.done} از {c.total} بخش کامل</b>
            <div className="progress"><i style={{ width: `${(c.done / c.total) * 100}%` }} /></div>
            {c.missing.length > 0 && <p className="small muted">مانده: {c.missing.join('، ')}</p>}
            {intake && INTAKE_FIELDS.map(([k, label]) => intake[k] && <p key={k} className="small"><b>{label}:</b> <span dir="auto">{intake[k]}</span></p>)}
            {intake && (intake.reviewed_at
              ? <p className="small"><span className="badge okb">بررسی شد</span> {intake.reviewer}</p>
              : <form action={reviewIntake.bind(null, id)}><button type="submit">فرم را بررسی کردم</button></form>)}
            <h2 style={{ marginTop: 14 }}>مدارک</h2>
            {docs.length === 0 && <p className="small muted">{intake?.no_documents ? 'بیمار گفته مدرکی ندارد.' : 'مدرکی فرستاده نشده.'}</p>}
            {docs.map(d => (
              <div key={d.id} className="doc-row">
                <span className="small">
                  <b>{DOC_KINDS[d.kind]}</b> · <a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" dir="ltr">{d.filename}</a> · {sizeText(d.size_bytes)} · {dateTime(d.uploaded_at)}
                  {d.note && <span className="muted"> · {d.note}</span>}
                  {d.mime.startsWith('image/') && <a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer"><img className="file-thumb" src={`/api/documents/${d.id}`} alt={d.filename} /></a>}
                </span>
                {d.reviewed_at ? <span className="badge okb">بررسی شد · {d.reviewer}</span>
                  : <form action={reviewDocument.bind(null, id, d.id)}><button type="submit" className="ghost">بررسی شد</button></form>}
              </div>
            ))}
            <h2 style={{ marginTop: 14 }}>لینک بیمار</h2>
            {link ? (
              <>
                <CopyLink url={`${origin}/intake/${link.token}`} />
                <p className="small muted">تا {dateTime(link.expires_at)} معتبر است. این لینک را فقط برای خود بیمار بفرستید (دایرکت یا پیامک).</p>
                <form action={revokeUploadLink.bind(null, id)}><button type="submit" className="ghost">باطل کردن لینک</button></form>
              </>
            ) : (
              <form action={createUploadLink.bind(null, id)}><button type="submit">ساخت لینک ۷ روزه برای بیمار</button></form>
            )}
            {filelog.length > 0 && <details style={{ marginTop: 10 }}><summary className="small">چه کسی چه کرد</summary>
              {filelog.map((l, i) => <p key={i} className="small muted" style={{ margin: '4px 0' }}>{l.actor === 'patient' ? 'بیمار' : l.who} · {LOG[l.action] || l.action} · {dateTime(l.at)}</p>)}</details>}
          </div>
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
