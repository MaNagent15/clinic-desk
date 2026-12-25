import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { addStaff, setStaffLogin } from '@/lib/actions.js';
import { ROLE_LABEL } from '@/lib/format.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

const MSG = { added: 'همکار اضافه شد.', bad: 'نام و نقش را وارد کنید.', last_admin: 'دست‌کم یک مدیر باید در فهرست ورود بماند.' };

export default async function StaffPage({ searchParams }) {
  const me = await requireStaff();
  const canEdit = me.role === 'admin';
  const { msg } = await searchParams;
  const { rows } = await db.query(`SELECT id, coalesce(name_fa, name) AS name, role, login_pick FROM staff WHERE active
    ORDER BY array_position(ARRAY['admin','front_desk','surgeon','physio'], role), name`);
  return (
    <>
      <PageHead icon="userCheck" title="همکاران و نقش‌ها" sub="کدام نام‌ها در فهرست کوتاه ورود بیایند، و افزودن نام تازه با نقش. نقش تعیین می‌کند چه منویی دیده شود." />
      {msg && MSG[msg] && <p className={msg === 'added' ? 'okmsg' : 'error'}>{MSG[msg]}</p>}
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>نام</th><th>نقش</th><th>در فهرست ورود</th></tr></thead>
          <tbody>
            {rows.map(s => (
              <tr key={s.id}>
                <td><b>{s.name}</b></td>
                <td>{ROLE_LABEL[s.role]}</td>
                <td>
                  <form className="inline" action={setStaffLogin.bind(null, s.id)}>
                    <input type="hidden" name="on" value={s.login_pick ? '0' : '1'} />
                    <span className={'badge ' + (s.login_pick ? 'okb' : 'P4')}>{s.login_pick ? 'هست' : 'نیست'}</span>
                    {canEdit && <button type="submit">{s.login_pick ? 'برداشتن' : 'گذاشتن'}</button>}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? (
        <form className="card" action={addStaff}>
          <h2>افزودن نام</h2>
          <label>نام (مثلاً: دکتر ا. احمدی)<input name="name" required maxLength={60} /></label>
          <label>نقش
            <select name="role" defaultValue="front_desk">
              <option value="admin">مدیر: همه‌چیز</option>
              <option value="front_desk">پذیرش: کارهای روزانه</option>
              <option value="surgeon">جراح: تقویم، بیماران، پیگیری</option>
              <option value="physio">فیزیوتراپ: تقویم، بیماران، پیگیری</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" name="login_pick" defaultChecked /> در فهرست ورود بیاید</label>
          <button className="primary" type="submit">افزودن</button>
          <p className="small muted">نام تازه فقط ورود و منو را می‌گیرد. برای نوبت‌گیری با این پزشک، وقت‌های او را جداگانه باید تعریف کرد.</p>
        </form>
      ) : <p className="small muted">افزودن نام فقط برای مدیر است.</p>}
    </>
  );
}
