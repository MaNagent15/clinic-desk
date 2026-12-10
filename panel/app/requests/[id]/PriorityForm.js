'use client';
import { useActionState } from 'react';
import { changePriority } from '@/lib/actions.js';

const LABEL = { P1: 'P1 · اورژانس', P2: 'P2 · همان روز', P3: 'P3 · این هفته', P4: 'P4 · عادی' };

export default function PriorityForm({ requestId, current }) {
  const [state, action, pending] = useActionState(changePriority.bind(null, requestId), null);
  return (
    <form action={action} className="stack">
      <select name="priority" defaultValue={current}>
        {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <textarea name="reason" required placeholder="دلیل تغییر (لازم است)، مثلاً: تماس گرفتم، تب ندارد." />
      {state?.error && <p className="error" style={{ margin: 0 }}>{state.error}</p>}
      {state?.ok && <p className="small" style={{ margin: 0, color: 'var(--ok)' }}>ثبت شد.</p>}
      <button type="submit" disabled={pending}>ثبت تغییر اولویت</button>
      <p className="small muted" style={{ margin: 0 }}>اولویت اول (از A3)، نام شما و دلیل ثبت می‌شود.</p>
    </form>
  );
}
