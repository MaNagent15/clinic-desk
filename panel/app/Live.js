'use client';
// Keeps the panel alive: every 20 s it asks /api/alerts, refreshes the queue page, puts the number of open P1/P2
// in the tab title, and shows a banner (and a beep, if switched on) when a new P1/P2 arrives.
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { faNum } from '@/lib/format.js';

const TITLE = 'میز پذیرش کلینیک';
const EVERY_MS = 20000;

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25].forEach(t => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.18);
    });
  } catch { /* no sound available */ }
}

export default function Live() {
  const router = useRouter();
  const path = usePathname();
  const [banner, setBanner] = useState(null);
  const [sound, setSound] = useState(false);
  const soundRef = useRef(false);
  const seen = useRef(undefined);        // id of the newest P1/P2 we already know about
  const pathRef = useRef(path);
  pathRef.current = path;

  useEffect(() => {
    const on = localStorage.getItem('clinic_sound') === '1';
    setSound(on); soundRef.current = on;
  }, []);

  useEffect(() => {
    let stop = false;
    async function poll() {
      try {
        const res = await fetch('/api/alerts', { cache: 'no-store' });
        if (!res.ok || stop) return;
        const a = await res.json();
        const urgent = a.p1 + a.p2;
        document.title = (urgent > 0 ? `(${faNum(urgent)}) ` : '') + TITLE;
        const id = a.latest ? a.latest.id : null;
        if (seen.current === undefined) seen.current = id;                    // first look: remember, do not alert
        else if (id && id !== seen.current) {
          seen.current = id;
          setBanner(a.latest);
          if (soundRef.current) beep();
        }
        if (pathRef.current === '/' || (pathRef.current === '/chats' && !document.querySelector('.chat-reply textarea')?.value)) router.refresh();
      } catch { /* offline: try again next time */ }
    }
    poll();
    const timer = setInterval(poll, EVERY_MS);
    return () => { stop = true; clearInterval(timer); };
  }, [router]);

  function toggleSound() {
    const next = !sound;
    setSound(next); soundRef.current = next;
    localStorage.setItem('clinic_sound', next ? '1' : '0');
    if (next) beep();                     // also lets the browser allow sound
  }

  return (
    <>
      {banner && (
        <div className={'alert-banner ' + banner.priority} role="alert">
          <b>{banner.priority} جدید</b>
          <a href={`/requests/${banner.id}`}>{banner.summary || 'درخواست فوری'}</a>
          <button type="button" onClick={() => setBanner(null)}>بستن</button>
        </div>
      )}
      <button type="button" className="sound-toggle" onClick={toggleSound} title="صدای هشدار P1/P2">
        {sound ? '🔔 صدا روشن' : '🔕 صدا خاموش'}
      </button>
    </>
  );
}
