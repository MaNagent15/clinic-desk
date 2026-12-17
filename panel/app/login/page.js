import { redirect } from 'next/navigation';
import { db } from '@/lib/db.js';
import { currentStaff } from '@/lib/auth.js';
import { ROLE_LABEL } from '@/lib/format.js';
import LoginForm from './LoginForm.js';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  if (await currentStaff()) redirect('/');
  const { rows: staff } = await db.query('SELECT id, coalesce(name_fa, name) AS name, role FROM staff WHERE active ORDER BY role, name');
  return (
    <div className="login-wrap"><div className="login card"><img className="logo-lg" src="/images/logo.png" alt="" />
      <h1>ورود به پنل</h1>
      <p className="sub">کلینیک ارتوپدی سرو · نسخه‌ی نمایشی با داده‌ی خیالی</p>
      <LoginForm staff={staff.map(s => ({ id: s.id, label: `${s.name} (${ROLE_LABEL[s.role]})` }))} />
    </div></div>
  );
}
