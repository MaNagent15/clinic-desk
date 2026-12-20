import { notFound } from 'next/navigation';
import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { proposeForRequest } from '@/lib/scheduler.js';
import { linkPatient, takeRequest, setRequestStatus, bookForRequest, callbackForRequest, confirmAppt, cancelAppt, rescheduleForRequest } from '@/lib/actions.js';
import CancelBox from '../../CancelBox.js';
import {
  dateTime, waiting, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, FLAG_LABEL, RED_FLAG_LABEL,
  APPT_TYPE_LABEL, APPT_STATUS_LABEL, CARE_STATUS_LABEL, MISSING_LABEL,
} from '@/lib/format.js';
import PriorityForm from './PriorityForm.js';
import { fullName, igName } from '../../ui.js';

export const dynamic = 'force-dynamic';

const ERRORS = {
  slot_taken: 'این وقت همین الان رزرو شد. وقت دیگری انتخاب کنید.',
  slot_in_past: 'این وقت گذشته است.',
  slot_does_not_fit_type: 'این وقت برای این نوع نوبت مناسب نیست.',
  no_phone: 'شماره‌ی تلفن بیمار ثبت نشده است.',
  cancel_reason: 'برای لغو نوبت، دلیل را بنویسید.',
  move_pending: 'برای این نوبت یک جابه‌جایی منتظر تأیید است. اول آن را تأیید یا لغو کنید.',
  appointment_not_active: 'این نوبت دیگر فعال نیست.',
  urgent_slot_held: 'این وقت فوری هنوز برای P2 نگه داشته شده است.',
  bad_phone: 'شماره‌ی تلفن درست نیست. مثال: ۰۹۱۲۱۲۳۴۵۶۷',
  link_failed: 'ثبت شماره انجام نشد. دوباره امتحان کنید.',
  p1_no_booking: 'برای P1 نوبت داده نمی‌شود.',
};

export default async function RequestPage({ params, searchParams }) {
  await requireStaff();
  const { id } = await params;
  const { error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { rows: [r] } = await db.query(`
    SELECT r.*, e.channel, e.text AS event_text, e.language, e.conversation_id, e.received_at,
           p.first_name, p.last_name, p.phone, p.date_of_birth, p.instagram_username, p.language AS patient_language,
           coalesce(s.name_fa, s.name) AS assigned_to_name, coalesce(c.name_fa, c.name) AS changed_by_name
    FROM requests r JOIN events e ON e.id = r.event_id
    LEFT JOIN patients p ON p.id = r.patient_id
    LEFT JOIN staff s ON s.id = r.assigned_to
    LEFT JOIN staff c ON c.id = r.priority_changed_by
    WHERE r.id = $1`, [id]);
  if (!r) notFound();

  const [{ rows: messages }, { rows: appts }, { rows: care }, { rows: callbacks }] = await Promise.all([
    r.conversation_id
      ? db.query('SELECT direction, sender, text, sent_at FROM messages WHERE conversation_id = $1 ORDER BY sent_at', [r.conversation_id])
      : { rows: [] },
    r.patient_id
      ? db.query(`SELECT a.id, a.type, a.status, a.created_by, a.request_id, a.replaces_id, sl.starts_at, coalesce(st.name_fa, st.name) AS provider
                  FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id
                  WHERE a.patient_id = $1 AND (sl.starts_at > now() OR a.request_id = $2) AND a.status NOT IN ('cancelled', 'expired')
                  ORDER BY sl.starts_at`, [r.patient_id, id])
      : { rows: [] },
    r.patient_id
      ? db.query(`SELECT pc.procedure_id, pc.surgery_date, pc.status, coalesce((SELECT cs.stage_fa FROM care_plan_steps cs WHERE cs.stage = pc.current_stage AND cs.stage_fa IS NOT NULL LIMIT 1), pc.current_stage) AS current_stage, coalesce(pr.name_fa, pr.name) AS name, coalesce(st.name_fa, st.name) AS surgeon
                  FROM patient_care pc JOIN procedures pr ON pr.id = pc.procedure_id LEFT JOIN staff st ON st.id = pc.surgeon_id
                  WHERE pc.patient_id = $1 ORDER BY pc.surgery_date DESC`, [r.patient_id])
      : { rows: [] },
    db.query(`SELECT id, due_at, status, attempts FROM callbacks WHERE request_id = $1 ORDER BY created_at`, [id]),
  ]);

  const open = r.status !== 'done';
  const hasBooking = appts.some(a => a.request_id === id && ['proposed', 'confirmed'].includes(a.status));
  const a4 = open && r.patient_id && !hasBooking ? await proposeForRequest(db, id) : null;
  const back = `/requests/${id}`;

  return (
    <>
      <p className="small"><a href="/">← صندوق ورودی</a></p>
      <h1>
        <span className={'badge ' + r.priority}>{r.priority} · {PRIORITY_LABEL[r.priority]}</span>{' '}
        {fullName(r)}
      </h1>
      <p className="sub">
        {TYPE_LABEL[r.type]} · {CHANNEL_LABEL[r.channel]} · {dateTime(r.created_at)} · انتظار {waiting(r.created_at)} · {STATUS_LABEL[r.status]}
        {r.assigned_to_name && ` · مسئول: ${r.assigned_to_name}`}
      </p>
      {error === 'taken_by_other' ? (
        <div className="warn">
          این درخواست را الان {r.assigned_to_name} برداشته است. مطمئنید می‌خواهید جایش را بگیرید؟
          <form action={takeRequest.bind(null, id)}><input type="hidden" name="force" value="1" /><button type="submit">برداشتن به هر حال</button></form>
        </div>
      ) : error && <div className="alert">{ERRORS[error] || error}</div>}

      {open && r.patient_id && !r.phone && (
        <div className="card">
          <h2>شماره‌ی بیمار را ثبت کنید</h2>
          <p className="small muted">{r.instagram_username ? 'فقط از اینستاگرام او را می‌شناسیم.' : 'شماره‌ای ثبت نشده.'} اگر شماره را در گفتگو یا تماس گرفتید، اینجا بنویسید. اگر بیمار قبلاً پرونده داشته باشد، این گفتگو به همان پرونده وصل می‌شود.</p>
          <form className="inline" action={linkPatient.bind(null, id)}>
            <input name="phone" dir="ltr" placeholder="۰۹۱۲…" required />
            <input name="first_name" placeholder="نام (اختیاری)" defaultValue={r.first_name || ''} />
            <input name="last_name" placeholder="نام خانوادگی (اختیاری)" defaultValue={r.last_name || ''} />
            <button type="submit">ثبت</button>
          </form>
        </div>
      )}

      {open && (
        <div className={'next ' + r.priority}>
          <b>قدم بعدی:</b>{' '}
          {r.priority === 'P1' ? (r.phone ? 'همین الان با بیمار تماس بگیرید و درخواست را بردارید.' : 'شماره‌ای از بیمار نداریم: درخواست را بردارید و همین الان در دایرکت اینستاگرام به او جواب بدهید.')
            : !r.assigned_to_name ? 'اول «برداشتن این درخواست» را بزنید.'
            : hasBooking ? 'نوبت را در کادر «نوبت‌ها» تأیید کنید و درخواست را ببندید.'
            : a4 && a4.status !== 'none' ? 'یکی از وقت‌های پیشنهادی را انتخاب کنید.'
            : r.type === 'cancel' ? 'نوبت را لغو کنید و درخواست را ببندید.'
            : 'جواب بیمار را بدهید و درخواست را ببندید.'}
        </div>
      )}

      <div className="grid">
        <div>
          <div className="card stack">
            <h2>خلاصه برای همکاران</h2>
            <p style={{ margin: 0 }}>{r.summary}</p>
            {r.red_flags.length > 0 && (
              <div className="chips">{r.red_flags.map(f => <span key={f} className="badge P1">{RED_FLAG_LABEL[f] || f}</span>)}</div>
            )}
            {r.flags.length > 0 && (
              <div className="chips">{r.flags.map(f => <span key={f} className="badge flag">⚠ {FLAG_LABEL[f]}</span>)}</div>
            )}
            {r.flags.length > 0 && <p className="small muted" style={{ margin: 0 }}>علامت‌ها فقط برای اطلاع همکاران است و اولویت را تغییر نمی‌دهد.</p>}
            {r.original_priority && (
              <p className="small" style={{ margin: 0 }}>
                اولویت از <b>{r.original_priority}</b> به <b>{r.priority}</b> تغییر کرد ({r.changed_by_name}، {dateTime(r.priority_changed_at)}): {r.priority_change_reason}
              </p>
            )}
            {r.missing.length > 0 && <p className="small" style={{ margin: 0 }}>اطلاعات ناقص: {r.missing.map(m => MISSING_LABEL[m] || m).join('، ')}</p>}
            {r.unreachable_at && <p className="error small" style={{ margin: 0 }}>سه بار تماس برگشتی بی‌پاسخ ماند ({dateTime(r.unreachable_at)}). با پیامک یا راه دیگر پیگیری کنید و بعد درخواست را ببندید.</p>}
          </div>

          <div className="card">
            <h2>پیام بیمار</h2>
            <div className="quote" dir="auto">{r.event_text}</div>
            {messages.length > 0 && (
              <>
                <h2 style={{ marginTop: 16 }}>گفتگو</h2>
                {messages.map((m, i) => (
                  <div key={i} className={'msg ' + m.sender}>
                    <div className="meta">{{ patient: 'بیمار', agent: 'دستیار خودکار', staff: 'همکار' }[m.sender]} · {dateTime(m.sent_at)}</div>
                    <div dir="auto">{m.text}</div>
                  </div>
                ))}
              </>
            )}
            {r.suggested_reply && (
              <>
                <h2 style={{ marginTop: 16 }}>پاسخ پیشنهادی{!/[\u0600-\u06FF]/.test(r.suggested_reply) && <span className="small muted"> (به انگلیسی، به زبان بیمار)</span>}</h2>
                <div className="quote" dir="auto">{r.suggested_reply}</div>
              </>
            )}
          </div>

          {open && r.priority === 'P1' && (
            <div className="card"><h2>نوبت</h2><p className="error" style={{ margin: 0 }}>P1: نوبت داده نمی‌شود. به بیمار گفته شده با ۱۱۵ تماس بگیرد.</p></div>
          )}
          {open && r.type === 'cancel' && (
            <div className="card"><h2>لغو نوبت</h2><p className="small muted" style={{ margin: 0 }}>نوبتی پیشنهاد نمی‌شود. نوبت‌های بیمار را در کادر «نوبت‌ها» با دلیل لغو کنید و بعد درخواست را ببندید.</p></div>
          )}
          {a4 && a4.status !== 'none' && r.priority !== 'P1' && (
            <div className="card">
              <h2>{a4.moving ? 'جابه‌جایی نوبت' : 'پیشنهاد نوبت'} · {APPT_TYPE_LABEL[a4.appointment_type]}</h2>
              {a4.moving && <p className="small" style={{ margin: 0 }}>نوبت فعلی بیمار: <b>{dateTime(a4.moving.starts_at)}</b>. با انتخاب وقت جدید، نوبت قبلی لغو می‌شود.</p>}
              <p className="small muted">{a4.reason}</p>
              {a4.options.map(o => (
                <form key={o.slot_id} className="slot"
                  action={a4.moving ? rescheduleForRequest.bind(null, id, a4.moving.id, o.slot_id) : bookForRequest.bind(null, id, r.patient_id, a4.appointment_type, o.slot_id)}>
                  <span className="t">{dateTime(o.start)}</span>
                  <span>{o.provider_fa || o.provider}</span>
                  {o.kind === 'urgent' && <span className="badge P2">وقت فوری</span>}
                  <button className="primary" type="submit" style={{ marginInlineStart: 'auto' }}>{a4.moving ? 'جابه‌جایی به این وقت' : 'رزرو و تأیید'}</button>
                </form>
              ))}
              {a4.status === 'callback' && (
                <form action={callbackForRequest.bind(null, id)}><button className="primary" type="submit">ثبت تماس برگشتی (ظرف ۱ ساعت)</button></form>
              )}
              {a4.status === 'waitlist' && (
                <form action={setRequestStatus.bind(null, id)}><input type="hidden" name="status" value="waitlist" /><button type="submit">قرار دادن در لیست انتظار</button></form>
              )}
            </div>
          )}
          {open && !r.patient_id && <div className="card small muted">بیمار ناشناس است؛ اول پرونده‌ی بیمار را بسازید (نسخه‌ی بعدی پنل) یا تماس بگیرید.</div>}
        </div>

        <div>
          <div className="card stack">
            <h2>کارها</h2>
            {open && <form action={takeRequest.bind(null, id)}><button type="submit">برداشتن این درخواست</button>{r.assigned_to_name && <span className="small muted"> · الان: {r.assigned_to_name}</span>}</form>}
            <form className="inline" action={setRequestStatus.bind(null, id)}>
              <select name="status" defaultValue={r.status}>
                {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="submit">ثبت وضعیت</button>
            </form>
            {open && r.phone && !callbacks.some(c => c.status === 'open') && (
              <form action={callbackForRequest.bind(null, id)}><button type="submit">ثبت تماس برگشتی</button></form>
            )}
            {callbacks.map(c => <p key={c.id} className="small" style={{ margin: 0 }}>تماس برگشتی: {dateTime(c.due_at)} · {c.status === 'open' ? 'باز' : c.status === 'done' ? 'انجام شد' : 'جواب نداد'}{c.attempts > 0 && ` · ${c.attempts} بار بی‌پاسخ`}</p>)}
          </div>

          <details className="card fold">
            <summary>تغییر اولویت</summary>
            <PriorityForm requestId={id} current={r.priority} />
          </details>

          <div className="card">
            <h2>بیمار</h2>
            {r.patient_id ? (
              <dl className="kv">
                <dt>تلفن</dt><dd dir="ltr" style={{ textAlign: 'end' }}>{r.phone || '—'}</dd>
                <dt>تاریخ تولد</dt><dd>{r.date_of_birth ? new Date(r.date_of_birth).toLocaleDateString('fa-IR-u-ca-persian') : '—'}</dd>
                <dt>اینستاگرام</dt><dd dir="ltr" style={{ textAlign: 'end' }}>{r.instagram_username ? igName(r.instagram_username) : '—'}</dd>
                <dt>زبان</dt><dd>{r.patient_language === 'fa' ? 'فارسی' : 'انگلیسی'}</dd>
              </dl>
            ) : <p className="muted" style={{ margin: 0 }}>در پرونده‌ها پیدا نشد.</p>}
            {care.map(c => (
              <p key={c.procedure_id + c.surgery_date} className="small" style={{ marginBottom: 0 }}>
                {c.name} · {new Date(c.surgery_date).toLocaleDateString('fa-IR-u-ca-persian')} · {c.surgeon} · {c.current_stage || '—'} · <b>{CARE_STATUS_LABEL[c.status] || c.status}</b>
              </p>
            ))}
          </div>

          <div className="card">
            <h2>نوبت‌ها</h2>
            {appts.length === 0 && <p className="muted" style={{ margin: 0 }}>نوبتی نیست.</p>}
            {appts.map(a => (
              <div key={a.id} className={'slot ' + a.status}>
                <span className="t">{dateTime(a.starts_at)}</span>
                <span className="small">{a.provider} · {APPT_TYPE_LABEL[a.type]} · {APPT_STATUS_LABEL[a.status]}{a.created_by === 'agent' ? ' (دستیار)' : ''}</span>
                {a.status === 'proposed' && (
                  <form className="inline" action={confirmAppt.bind(null, a.id, back)}><button className="primary" type="submit">تأیید</button></form>
                )}
                {['proposed', 'confirmed'].includes(a.status) && <CancelBox action={cancelAppt.bind(null, a.id, back)} />}
                {a.replaces_id && <span className="small muted">جایگزین نوبت قبلی؛ با تأیید، نوبت قبلی لغو می‌شود</span>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
