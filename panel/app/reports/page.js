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
  const [{ rows: pr }, { rows: ty }, { rows: ch }, { rows: [t] }] = await Promise.all([
    db.query(`SELECT priority AS k, count(*) AS n FROM requests WHERE ${recent} GROUP BY 1 ORDER BY 1`),
    db.query(`SELECT type AS k, count(*) AS n FROM requests WHERE ${recent} GROUP BY 1 ORDER BY 2 DESC`),
    db.query(`SELECT e.channel AS k, count(*) AS n FROM requests r JOIN events e ON e.id = r.event_id WHERE r.created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC`),
    db.query(`SELECT count(*) AS total, count(*) FILTER (WHERE status = 'done') AS done, count(*) FILTER (WHERE status <> 'done' AND assigned_to IS NULL) AS nobody FROM requests WHERE ${recent}`),
  ]);
  const prColor = k => ({ P1: 'var(--p1)', P2: '#e07a1f', P3: 'var(--p3)', P4: '#8a94a6' }[k]);
  return (
    <>
      <PageHead icon="📊" tone="purple" title="گزارش ۳۰ روز اخیر" sub="از داده‌ی همین پنل (داده‌ی خیالی)." />
      <div className="stats">
        <div className="stat s-green"><b>{faNum(t.total)}</b><span>همه‌ی درخواست‌ها</span></div>
        <div className="stat s-blue"><b>{faNum(t.done)}</b><span>بسته‌شده</span></div>
        <div className="stat s-orange"><b>{faNum(t.total - t.done)}</b><span>هنوز باز</span></div>
        <div className="stat s-red"><b>{faNum(t.nobody)}</b><span>باز و بدون مسئول</span></div>
      </div>
      <div className="three">
        <Bars title="اولویت" rows={pr} labels={PRIORITY_LABEL} color={prColor} />
        <Bars title="کانال" rows={ch} labels={CHANNEL_LABEL} color={() => 'var(--accent)'} />
        <Bars title="نوع درخواست" rows={ty} labels={TYPE_LABEL} color={() => '#7a5cc2'} />
      </div>
    </>
  );
}
