import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { addStaff, setStaffLogin, removeStaff, setStaffRole, saveAccess, addRole, removeRole } from '@/lib/actions.js';
import { allowedFor, listRoles } from '@/lib/access.js';
import { PAGES, PAGE_SECTIONS, ADMIN_ONLY } from '@/lib/roles.js';
import { PageHead } from '../ui.js';
import AccessTable from './AccessTable.js';

export const dynamic = 'force-dynamic';

const MSG = {
  added: ['ok', 'همکار اضافه شد.'], saved: ['ok', 'ذخیره شد.'], removed: ['ok', 'همکار حذف شد؛ دیگر نمی‌تواند وارد شود.'],
  bad: ['err', 'نام و نقش را وارد کنید.'], role_added: ['ok', 'نقش اضافه شد؛ صفحه‌هایش را در جدول دسترسی تیک بزنید.'], role_removed: ['ok', 'نقش حذف شد.'],
  role_exists: ['err', 'این نقش از قبل هست.'], role_in_use: ['err', 'این نقش به کسی داده شده؛ اول نقش آن‌ها را عوض کنید.'], role_builtin: ['err', 'نقش‌های اصلی حذف نمی‌شوند.'], last_admin: ['err', 'دست‌کم یک مدیر باید بماند.'], self: ['err', 'نمی‌توانید خودتان را حذف کنید.'],
};

export default async function StaffPage({ searchParams }) {
  const me = await requireStaff();
  const canEdit = me.role === 'admin';
  const { msg } = await searchParams;
  const { rows } = await db.query(`SELECT id, coalesce(name_fa, name) AS name, role, login_pick FROM staff WHERE active
    ORDER BY array_position(ARRAY['admin','front_desk','surgeon','physio'], role), name`);
  const roles = await listRoles();
  const others = roles.filter(r => r.key !== 'admin');
  const access = Object.fromEntries(await Promise.all(others.map(async r => [r.key, await allowedFor(r.key)])));
  const label = Object.fromEntries(roles.map(r => [r.key, r.label]));
  const labelOf = Object.fromEntries(PAGES);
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
                  {roles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                </select>
                <button type="submit">ذخیره‌ی نقش</button>
              </form>
            ) : <span>{label[s.role]}</span>}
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
          <fieldset className="role-pick">
            <legend>نقش (یکی را انتخاب کنید)</legend>
            {roles.map(r => (
              <label key={r.key} className="check"><input type="radio" name="role" value={r.key} required /> {r.label}</label>
            ))}
          </fieldset>
          <label className="check"><input type="checkbox" name="login_pick" defaultChecked /> در فهرست ورود بیاید</label>
          <button className="primary" type="submit">افزودن</button>
          <p className="small muted">نام تازه فقط ورود و منو را می‌گیرد. برای نوبت‌گیری با این پزشک، وقت‌های او را جداگانه باید تعریف کرد.</p>
        </form>
      )}

      <h2>نقش‌ها</h2>
      <div className="card">
        <ul className="role-list">
          {roles.map(r => (
            <li key={r.key}>
              <b>{r.label}</b> <span className="small muted">{r.people} نفر{r.builtin ? ' · اصلی' : ''}</span>
              {canEdit && !r.builtin && (
                <form className="inline" action={removeRole.bind(null, r.key)}><button className="danger" type="submit" disabled={r.people > 0} title={r.people > 0 ? 'اول نقش آن‌ها را عوض کنید' : ''}>حذف نقش</button></form>
              )}
            </li>
          ))}
        </ul>
        {canEdit && (
          <form className="inline" action={addRole}>
            <input name="label" required maxLength={40} placeholder="نقش تازه، مثلاً: منشی، روابط عمومی" aria-label="نام نقش تازه" />
            <button className="primary" type="submit">افزودن نقش</button>
          </form>
        )}
      </div>

      <h2>دسترسی هر نقش</h2>
      <p className="small muted">با تیک هر ردیف، آن صفحه برای آن نقش باز می‌شود؛ تیک سرتیتر یک بخش، همه‌ی صفحه‌های آن بخش را یک‌جا می‌گذارد یا برمی‌دارد. مدیر همیشه همه‌چیز دارد. صفحه‌ای که تیک ندارد در منو دیده نمی‌شود و باز نمی‌شود.</p>
      <form className="card" style={{ padding: 0 }} action={saveAccess}>
        <AccessTable roles={others} sections={PAGE_SECTIONS.map(([t, keys]) => [t, keys.map(k => [k, labelOf[k]])])} initial={access} canEdit={canEdit} adminOnly={ADMIN_ONLY} />
        {canEdit && <div style={{ padding: 12 }}><button className="primary" type="submit">ذخیره‌ی دسترسی‌ها</button></div>}
      </form>
    </>
  );
}
