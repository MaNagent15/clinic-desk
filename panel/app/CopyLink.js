'use client';
import { useState } from 'react';

export default function CopyLink({ url }) {
  const [done, setDone] = useState(false);
  return (
    <div className="copy-row">
      <input readOnly dir="ltr" value={url} onFocus={e => e.target.select()} />
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the field is selectable */ } }}>{done ? 'کپی شد' : 'کپی لینک'}</button>
    </div>
  );
}
