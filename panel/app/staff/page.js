import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { addStaff, setStaffLogin, removeStaff, setStaffRole, saveAccess } from '@/lib/actions.js';
import { allowedFor } from '@/lib/access.js';
import { PAGES, ADMIN_ONLY } from '@/lib/roles.js';
import { ROLE_LABEL } from '@/lib/format.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

const MSG = {
  added: ['ok', 'همکار اضافه شد.'], saved: ['ok', 'ذخیره شد.'], removed: ['ok', 'همکار حذف شد؛ دیگر نمی‌تواند وارد شود.'],
  bad: ['err', 'نام و نقش را وارد کنید.'], last_admin: ['err', 'دست‌کم یک مدیر باید بماند.'], self: ['err', 'نمی‌توانید خودتان را حذف کنید.'],
};
const COLS = ['front_desk', 'surgeon', 'physio'];

export default async function StaffPage({ searchParams }) {
  const me = await requireStaff();
  const canEdit = me.role === 'admin';
  const { msg } = await searchParams;
  const { rows } = await db.query(`SELECT id, coalesce(name_fa, name) AS name, role, login_pick FROM staff WHERE active
    ORDER BY array_position(ARRAY['admin','front_desk','surgeon','physio'], role), name`);
  const access = Object.fromEntries(await Promise.all(COLS.map(async r => [r, await allowedFor(r)])));
  const m = MSG[msg];
  return (
    <>
      <PageHead icon="userCheck" title="همکاران و نقش‌ها" sub="چه کسانی وارد می‌شوند و هر نقش به کدام صفحه‌ها دسترسی دارد." />
      {m && <p className={m[0] === 'ok' ? 'okmsg' : 'error'} role="status">{m[1]}</p>}

      <h2>همکاران</h2>
      {rows.map(s => (
        <div key={s.id} className="card staff-card">
          <div className="staff-name"><b>{s.name}</b>{s.id === me.id && <span className="small muted"> (شما)</span>}</div>
          <div className="staff-line">
            {canEdit ? (
              <form className="inline" action={setStaffRole.bind(null, s.id)}>
                <select name="role" defaultValue={s.role} aria-label={'نقش ' + s.name}>
                  {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button type="submit">ذخیره‌ی نقش</button>
              </form>
            ) : <span>{ROLE_LABEL[s.role]}</span>}
          </div>
          <div className="staff-line">
            <form className="inline" action={setStaffLogin.bind(null, s.id)}>
              <input type="hidden" name="on" value={s.login_pick ? '0' : '1'} />
              <span className={'badge ' + (s.login_pick ? 'okb' : 'P4')}>{s.login_pick ? 'در فهرست ورود' : 'در فهرست ورود نیست'}</span>
              {canEdit && <button type="submit">{s.login_pick ? 'برداشتن' : 'گذاشتن'}</button>}
            </form>
            {canEdit && s.id !== me.id && (
              <details className="del">
                <summary>حذف</summary>
                <form action={removeStaff.bind(null, s.id)}>
                  <p className="small">{s.name} دیگر نمی‌تواند وارد شود. سابقه‌ی کارهایش می‌ماند.</p>
                  <button className="danger" type="submit">بله، حذف شود</button>
                </form>
              </details>
            )}
          </div>
        </div>
      ))}

      {canEdit && (
        <form className="card" action={addStaff}>
          <h2>افزودن نام</h2>
          <label>نام (مثلاً: دکتر ا. احمدی)<input name="name" required maxLength={60} /></label>
          <label>نقش
            <select name="role" defaultValue="front_desk">
              {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" name="login_pick" defaultChecked /> در فهرست ورود بیاید</label>
          <button className="primary" type="submit">افزودن</button>
          <p className="small muted">نام تازه فقط ورود و منو را می‌گیرد. برای نوبت‌گیری با این پزشک، وقت‌های او را جداگانه باید تعریف کرد.</p>
        </form>
      )}

      <h2>دسترسی هر نقش</h2>
      <p className="small muted">مدیر همیشه به همه‌چیز دسترسی دارد. صفحه‌ای که تیک ندارد در منو دیده نمی‌شود و باز نمی‌شود.</p>
      <form className="card table-wrap" style={{ padding: 0 }} action={saveAccess}>
        <table>
          <thead><tr><th>صفحه</th><th>{ROLE_LABEL.admin}</th>{COLS.map(r => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead>
          <tbody>
            {PAGES.map(([page, label]) => (
              <tr key={page}>
                <td>{label}</td>
                <td><input type="checkbox" checked disabled aria-label={`${label}: ${ROLE_LABEL.admin}`} /></td>
                {COLS.map(r => (
                  <td key={r}><input type="checkbox" name={`${r}|${page}`} defaultChecked={access[r].includes(page)} disabled={!canEdit || ADMIN_ONLY.includes(page)} aria-label={`${label}: ${ROLE_LABEL[r]}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {canEdit && <div style={{ padding: 12 }}><button className="primary" type="submit">ذخیره‌ی دسترسی‌ها</button></div>}
      </form>
    </>
  );
}
