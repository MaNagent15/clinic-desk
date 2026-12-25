import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { faNum, PRIORITY_LABEL, TYPE_LABEL, CHANNEL_LABEL } from '@/lib/format.js';
import { PageHead } from '../ui.js';
import { visitRows, summarize, groupBy, rangeOf, RANGES } from '@/lib/visit-report.js';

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

export default async function ReportsPage({ searchParams }) {
  await requireStaff();
  const sp = await searchParams;
  const days = rangeOf(sp.r);
  const vrows = await visitRows(db, days);
  const vs = summarize(vrows);
  const byDoctor = groupBy(vrows, r => r.doctor);
  const byDay = groupBy(vrows, r => r.day).reverse();
  const P = v => (v === null ? '—' : faNum(v) + '٪');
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
      <PageHead icon="chart" tone="purple" title="گزارش‌ها" sub="از داده‌ی همین پنل (داده‌ی خیالی)." />
      <h2 className="sec">نوبت‌ها و حضور</h2>
      <div className="days">
        {RANGES.map(n => <a key={n} className={'btn tab' + (n === days ? ' on' : '')} href={`/reports?r=${n}`}>{faNum(n)} روز اخیر</a>)}
        <a className="btn" href={`/reports/export?r=${days}`}>دانلود فایل اکسل (CSV)</a>
      </div>
      {vs.scheduled === 0 && <div className="card muted">در این بازه نوبتی ثبت نشده.</div>}
      {vs.scheduled > 0 && (
        <>
          <div className="stats">
            <div className="stat s-blue"><b>{faNum(vs.scheduled)}</b><span>نوبت</span></div>
            <div className="stat s-green"><b>{P(vs.attendance)}</b><span>حضور ({faNum(vs.done)} از {faNum(vs.held)})</span></div>
            <div className="stat s-orange"><b>{P(vs.no_show_rate)}</b><span>نیامد ({faNum(vs.no_show)})</span></div>
            <div className="stat s-red"><b>{P(vs.cancel_rate)}</b><span>لغو ({faNum(vs.cancelled)}، بیمار: {faNum(vs.cancelled_by_patient)})</span></div>
          </div>
          <div className="stats">
            <div className="stat s-green"><b>{P(vs.confirm_rate)}</b><span>بیمار با لینک تأیید کرد</span></div>
            <div className="stat s-orange"><b>{faNum(vs.unanswered)}</b><span>هنوز جواب نداده</span></div>
            <div className="stat s-blue"><b>{faNum(vs.chased)}</b><span>کار تماس پیگیری ساخته شد</span></div>
            <div className="stat s-red"><b>{faNum(vs.unclosed)}</b><span>وقتش گذشته و بسته نشده</span></div>
          </div>
          <div className="table-wrap">
            <table className="rep">
              <thead><tr><th>پزشک</th><th>نوبت</th><th>آمد</th><th>نیامد</th><th>لغو</th><th>حضور</th><th>تأیید بیمار</th></tr></thead>
              <tbody>
                {byDoctor.map(d => (
                  <tr key={d.key}><td>{d.key}</td><td>{faNum(d.scheduled)}</td><td>{faNum(d.done)}</td><td>{faNum(d.no_show)}</td><td>{faNum(d.cancelled)}</td><td>{P(d.attendance)}</td><td>{P(d.confirm_rate)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="card rep-days">
            <summary>روز به روز</summary>
            <div className="table-wrap">
              <table className="rep">
                <thead><tr><th>روز</th><th>نوبت</th><th>آمد</th><th>نیامد</th><th>لغو</th><th>بسته‌نشده</th></tr></thead>
                <tbody>
                  {byDay.map(d => (
                    <tr key={d.key}><td><a href={`/today?day=${d.key}`}>{d.key}</a></td><td>{faNum(d.scheduled)}</td><td>{faNum(d.done)}</td><td>{faNum(d.no_show)}</td><td>{faNum(d.cancelled)}</td><td>{faNum(d.unclosed)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <p className="small muted">حضور = آمد ÷ (آمد + نیامد). نرخ لغو از همه‌ی نوبت‌های ثبت‌شده است. نوبت پیشنهادی که کسی تأیید نکرد حساب نمی‌شود.</p>
        </>
      )}
      <h2 className="sec">درخواست‌ها و پیام‌ها (۳۰ روز اخیر)</h2>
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
