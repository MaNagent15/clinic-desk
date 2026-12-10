'use client';
import { useActionState } from 'react';
import { login } from '@/lib/actions.js';

export default function LoginForm({ staff }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action}>
      <label>نام
        <select name="staff_id" required defaultValue="">
          <option value="" disabled>انتخاب کنید</option>
          {staff.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </label>
      <label>رمز پنل
        <input type="password" name="password" required autoComplete="current-password" />
      </label>
      {state?.error && <p className="error">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>ورود</button>
    </form>
  );
}
