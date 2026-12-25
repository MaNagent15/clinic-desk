import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { dateTime, faNum } from '@/lib/format.js';
import { PageHead, Empty } from '../ui.js';
import { AlertBubble } from '../TelegramMock.js';

export const dynamic = 'force-dynamic';

export default async function AlertsPage() {
  await requireStaff();
  const { rows } = await db.query(`SELECT r.id, r.priority, r.summary, r.created_at, r.status, p.first_name, coalesce(s.name_fa, s.name) AS assigned
    FROM requests r LEFT JOIN patients p ON p.id = r.patient_id LEFT JOIN staff s ON s.id = r.assigned_to
    WHERE r.priority IN ('P1','P2') ORDER BY r.created_at DESC LIMIT 20`);
  return (
    <>
      <PageHead icon="bell" tone="red" title="هشدار به همکاران" sub="متنی که برای موارد فوری به تلگرام همکاران می‌رود. ارسال واقعی هنوز وصل نیست؛ این پیش‌نمایش است." />
      <p className="small"><a href="/demo/alerts">نمونه‌ی قابل نمایش برای دیگران ←</a></p>
      {rows.length === 0 && <Empty image="empty-inbox">مورد فوری نداریم.</Empty>}
      <div className="tg">
        {rows.map(r => (
          <AlertBubble key={r.id} priority={r.priority} name={r.first_name} summary={r.summary} time={dateTime(r.created_at)}>
            <a href={`/requests/${r.id}`}>{r.status === 'done' ? 'بسته شده' : r.assigned ? `${r.assigned} برداشته` : 'باز کردن و برداشتن ←'}</a>
          </AlertBubble>
        ))}
      </div>
      <p className="small muted">متن هشدار فقط خلاصه دارد، نه نام خانوادگی یا متن کامل پیام ({faNum(rows.length)} مورد آخر).</p>
    </>
  );
}
