'use client';
// Phone only: shows or hides the side menu (the CSS hides this button on wide screens).
import { useState } from 'react';

export default function MenuButton() {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" className="menu-btn" aria-expanded={open} onClick={() => { setOpen(!open); document.querySelector('.side')?.classList.toggle('open', !open); }}>
      {open ? '✕ بستن' : '☰ منو'}
    </button>
  );
}
