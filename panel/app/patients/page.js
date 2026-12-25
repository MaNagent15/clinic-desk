import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { faNum } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName, igName } from '../ui.js';

export const dynamic = 'force-dynamic';

export default async function PatientsPage({ searchParams }) {
  await requireStaff();
  const q = String((await searchParams).q || '').trim().slice(0, 60);
  const { rows } = await db.query(`
    SELECT p.id, p.first_name, p.last_name, p.phone, p.instagram_username,
      (SELECT count(*) FROM requests r WHERE r.patient_id = p.id AND r.status <> 'done') AS open_requests,
      (SELECT count(*) FROM patient_care pc WHERE pc.patient_id = p.id AND pc.status <> 'completed') AS in_care
    FROM patients p
    WHERE $1 = '' OR concat_ws(' ', p.first_name, p.last_name, p.phone, p.instagram_username) ILIKE '%' || $1 || '%'
    ORDER BY p.last_name NULLS LAST, p.first_name LIMIT 200`, [q]);
  return (
    <>
      <PageHead icon="users" tone="purple" title="پرونده‌ی بیماران" sub="جستجو با نام، تلفن یا نام کاربری." />
      <form className="search"><input name="q" defaultValue={q} placeholder="مثلاً: احمدی یا ۹۸۹۱۲+" /><button className="primary" type="submit">جستجو</button></form>
      {rows.length === 0 && <Empty>بیماری پیدا نشد.</Empty>}
      <div className="people">
        {rows.map(p => (
          <a key={p.id} className="person" href={`/patients/${p.id}`}>
            <Avatar name={fullName(p)} />
            <span>
              <b>{fullName(p)}</b>
              <small dir="ltr">{p.phone || (p.instagram_username ? igName(p.instagram_username) : '—')}</small>
              <span className="chips">
                {p.open_requests > 0 && <span className="badge P2">{faNum(p.open_requests)} درخواست باز</span>}
                {p.in_care > 0 && <span className="badge P3">تحت پیگیری</span>}
              </span>
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
