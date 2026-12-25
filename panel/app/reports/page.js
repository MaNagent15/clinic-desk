import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { faNum, PRIORITY_LABEL, TYPE_LABEL, CHANNEL_LABEL } from '@/lib/format.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

function Bars({ title, rows, labels, color }) {
  const max = Math.max(1, ...rows.map(r => Number(r.n)));
  return (
    <div className="card">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="muted">داده‌ای نیست.</p>}
      {rows.map(r => (
        <div key={r.k} className="bar-row">
          <span>{labels[r.k] || r.k}</span>
          <span className="bar"><i style={{ width: `${(Number(r.n) / max) * 100}%`, background: color(r.k) }} /></span>
          <b>{faNum(r.n)}</b>
        </div>
      ))}
    </div>
  );
}

export default async function ReportsPage() {
  await requireStaff();
  const recent = `created_at > now() - interval '30 days'`;
  const [{ rows: pr }, { rows: ty }, { rows: ch }, { rows: [t] }, { rows: [k] }] = await Promise.all([
    db.query(`SELECT priority AS k, count(*) AS n FROM requests WHERE ${recent} GROUP BY 1 ORDER BY 1`),
    db.query(`SELECT type AS k, count(*) AS n FROM requests WHERE ${recent} GROUP BY 1 ORDER BY 2 DESC`),
    db.query(`SELECT e.channel AS k, count(*) AS n FROM requests r JOIN events e ON e.id = r.event_id WHERE r.created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC`),
    db.query(`SELECT count(*) AS total, count(*) FILTER (WHERE status = 'done') AS done, count(*) FILTER (WHERE status <> 'done' AND assigned_to IS NULL) AS nobody FROM requests WHERE ${recent}`),
    db.query(`SELECT
      (SELECT count(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.channel = 'instagram' AND m.sender = 'patient' AND m.sent_at > now() - interval '30 days') AS ig_in,
      (SELECT count(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.channel = 'instagram' AND m.sender = 'agent' AND m.sent_at > now() - interval '30 days') AS ig_agent,
      (SELECT count(*) FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.channel = 'instagram' AND m.sender = 'staff' AND m.sent_at > now() - interval '30 days') AS ig_staff,
      (SELECT count(*) FROM calls WHERE started_at > now() - interval '30 days') AS calls,
      (SELECT round(avg(extract(epoch FROM done_at - created_at)) / 60) FROM requests WHERE status = 'done' AND done_at IS NOT NULL AND ${recent}) AS hours_to_close`),
  ]);
  const prColor = k => ({ P1: 'var(--p1)', P2: '#e07a1f', P3: 'var(--p3)', P4: '#8a94a6' }[k]);
  return (
    <>
      <PageHead icon="chart" tone="purple" title="گزارش ۳۰ روز اخیر" sub="از داده‌ی همین پنل (داده‌ی خیالی)." />
      <div className="stats">
        <div className="stat s-green"><b>{faNum(t.total)}</b><span>همه‌ی درخواست‌ها</span></div>
        <div className="stat s-blue"><b>{faNum(t.done)}</b><span>بسته‌شده</span></div>
        <div className="stat s-orange"><b>{faNum(t.total - t.done)}</b><span>هنوز باز</span></div>
        <div className="stat s-red"><b>{faNum(t.nobody)}</b><span>باز و بدون مسئول</span></div>
      </div>
      <div className="stats">
        <div className="stat s-green"><b>{faNum(k.ig_in)}</b><span>پیام‌های دایرکت بیماران</span></div>
        <div className="stat s-blue"><b>{faNum(k.ig_agent)}</b><span>جواب دستیار خودکار</span></div>
        <div className="stat s-orange"><b>{faNum(k.ig_staff)}</b><span>جواب همکاران از پنل</span></div>
        <div className="stat s-red"><b>{faNum(k.calls)}</b><span>تماس تلفنی ثبت‌شده</span></div>
      </div>
      <p className="small muted">میانگین زمان تا بسته‌شدن درخواست‌ها: {k.hours_to_close === null ? '—' : k.hours_to_close >= 90 ? `${faNum(Math.round(k.hours_to_close / 60))} ساعت` : `${faNum(k.hours_to_close)} دقیقه`}</p>
      <div className="three">
        <Bars title="اولویت" rows={pr} labels={PRIORITY_LABEL} color={prColor} />
        <Bars title="کانال" rows={ch} labels={CHANNEL_LABEL} color={() => 'var(--accent)'} />
        <Bars title="نوع درخواست" rows={ty} labels={TYPE_LABEL} color={() => '#7a5cc2'} />
      </div>
    </>
  );
}
