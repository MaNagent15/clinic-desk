'use client';
// Switch for the P1/P2 beep. Lives in the side menu (and so in the phone drawer); Live.js listens for the change.
import { useEffect, useState } from 'react';
import Icon from './Icon.js';

export default function SoundToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(localStorage.getItem('clinic_sound') === '1'), []);
  const flip = () => {
    const next = !on;
    setOn(next);
    localStorage.setItem('clinic_sound', next ? '1' : '0');
    window.dispatchEvent(new CustomEvent('clinic-sound', { detail: next }));
  };
  return (
    <button type="button" className="side-btn" onClick={flip} aria-pressed={on} title="صدای هشدار برای کارهای فوری">
      <Icon name={on ? 'soundOn' : 'soundOff'} size={18} /><span className="label">{on ? 'صدای هشدار روشن' : 'صدای هشدار خاموش'}</span>
    </button>
  );
}

// Phone: the work map beside the page is hidden; this opens it as a sheet.
export function GuideButton() {
  return (
    <button type="button" className="side-btn guide-btn" onClick={() => { window.dispatchEvent(new Event('clinic-close-drawer')); window.dispatchEvent(new Event('clinic-guide')); }}>
      <Icon name="help" size={18} /><span className="label">راهنمای این صفحه</span>
    </button>
  );
}
