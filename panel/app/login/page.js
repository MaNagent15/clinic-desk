import { redirect } from 'next/navigation';
import { db } from '@/lib/db.js';
import { currentStaff } from '@/lib/auth.js';
import { ROLE_LABEL } from '@/lib/format.js';
import LoginForm from './LoginForm.js';
import { BRAND } from '@/lib/brand.js';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await currentStaff()) redirect('/');
  const { rows: staff } = await db.query(`SELECT id, coalesce(name_fa, name) AS name, role FROM staff WHERE active AND login_pick ORDER BY array_position(ARRAY['admin','front_desk','surgeon','physio'], role), name`);
  return (
    <div className="login-wrap"><div className="login card"><img className="logo-lg" src={BRAND.logo} alt="" width="64" height="64" />
      <h1>ورود به پنل</h1>
      <p className="sub">{BRAND.name}</p>
      <LoginForm staff={staff.map(s => ({ id: s.id, label: s.name, role: ROLE_LABEL[s.role] }))} />
    </div></div>
  );
}
