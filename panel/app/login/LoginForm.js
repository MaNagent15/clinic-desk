'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import { login } from '@/lib/actions.js';

// A small list that opens right under the field (same width as the password field), not a full-screen phone picker.
function NamePicker({ staff }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [hot, setHot] = useState(-1);
  const box = useRef(null);
  const chosen = staff.find(s => s.id === value);
  useEffect(() => {
    const away = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const pick = s => { setValue(s.id); setOpen(false); box.current?.querySelector('button.picker-btn')?.focus(); };
  const onKey = e => {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setHot(Math.max(0, staff.findIndex(s => s.id === value))); return; }
      setHot(h => (h + (e.key === 'ArrowDown' ? 1 : -1) + staff.length) % staff.length);
    } else if ((e.key === 'Enter' || e.key === ' ') && open && hot >= 0) { e.preventDefault(); pick(staff[hot]); }
  };
  return (
    <div className="picker" ref={box} onKeyDown={onKey}>
      <input type="hidden" name="staff_id" value={value} />
      <button type="button" className="picker-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => { setOpen(!open); setHot(-1); }}>
        <span className={chosen ? '' : 'muted'}>{chosen ? chosen.label : 'انتخاب کنید'}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <ul className="picker-list" role="listbox" aria-label="نام">
          {staff.map((s, i) => (
            <li key={s.id} role="option" aria-selected={s.id === value} className={(i === hot ? 'hot ' : '') + (s.id === value ? 'on' : '')} onClick={() => pick(s)}>
              <b>{s.label}</b><span>{s.role}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function LoginForm({ staff }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <form action={action}>
      <label>نام <NamePicker staff={staff} /></label>
      <label>رمز پنل
        <input type="password" name="password" required autoComplete="current-password" />
      </label>
      {state?.error && <p className="error">{state.error}</p>}
      <button className="primary" type="submit" disabled={pending}>ورود</button>
    </form>
  );
}
