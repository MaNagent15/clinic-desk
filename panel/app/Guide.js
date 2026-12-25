'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

// The map of the daily work, shown beside every staff page. The step that belongs to the current page is lit.
const STEPS = [
  ['in', '📨', 'پیام یا تماس می‌رسد', 'اینستاگرام، تلفن، پیگیری', '/chats'],
  ['pri', '🚦', 'اولویت مشخص می‌شود', 'اورژانس ← عادی', '/?f=urgent'],
  ['box', '📥', 'در صندوق ورودی می‌نشیند', 'فوری‌ها بالا', '/'],
  ['take', '🙋', 'یک نفر برمی‌دارد', 'هر کار یک مسئول دارد', '/?f=mine'],
  ['act', '📅', 'نوبت یا تماس', 'تأیید با انسان است', '/approvals'],
  ['done', '✅', 'بسته و پیگیری', 'هیچ‌کس گم نمی‌شود', '/followup'],
];

// path → [lit step, what to do on this page]
const PAGES = {
  '/': ['box', ['از بالا شروع کنید.', 'روی کارت بزنید تا جزئیات باز شود.', 'خط سبز هر کارت می‌گوید چه کنید.']],
  '/requests': ['take', ['«قدم بعدی» بالای صفحه است.', 'اول درخواست را بردارید.', 'بعد نوبت بدهید یا تماس بگیرید.']],
  '/callbacks': ['act', ['شماره را بزنید و تماس بگیرید.', 'نتیجه را ثبت کنید.']],
  '/approvals': ['act', ['وقت و دکتر را بررسی کنید.', '«تأیید نوبت» را بزنید یا با دلیل لغو کنید.']],
  '/calendar': ['act', ['رنگ سبز: تأییدشده؛ آبی: منتظر تأیید.', 'خط‌چین: خالی.']],
  '/chats': ['in', ['گفتگو را از لیست انتخاب کنید.', 'برای جواب دادن، اول «برداشتن گفتگو» را بزنید.']],
  '/calls': ['in', ['نتیجه و خلاصه‌ی هر تماس.']],
  '/followup': ['done', ['قرمز و نارنجی را اول ببینید.', 'روی بیمار بزنید تا پرونده باز شود.']],
  '/patients': ['done', ['با نام یا تلفن جستجو کنید.']],
  '/alerts': ['pri', ['متن هشداری که به همکاران می‌رود.']],
  '/reports': ['done', ['مرور ۳۰ روز اخیر.']],
  '/agents': ['in', ['روشن یا خاموش کردن دستیارها (فقط مدیر).']],
};

function Map() {
  const path = usePathname();
  const f = useSearchParams().get('f');
  const [open, setOpen] = useState(true);
  const [sheet, setSheet] = useState(false);               // phone: shown as a sheet from the menu button «راهنمای این صفحه»
  useEffect(() => setOpen(window.innerWidth >= 1250), []);   // closed on tablets: the page comes first
  useEffect(() => {
    const show = () => { setSheet(true); setOpen(true); };
    const onKey = e => { if (e.key === 'Escape') setSheet(false); };
    window.addEventListener('clinic-guide', show); window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('clinic-guide', show); window.removeEventListener('keydown', onKey); };
  }, []);
  useEffect(() => setSheet(false), [path]);
  const key = '/' + (path.split('/')[1] || '');
  if (key === '/demo') return null;   // demo pages are shown to outsiders
  const [lit, tips] = PAGES[key] || PAGES['/'];
  const now = key === '/' && f === 'urgent' ? 'pri' : key === '/' && f === 'mine' ? 'take' : lit;
  return (
    <aside className={'guide' + (sheet ? ' sheet' : '')} aria-label="نقشه‌ی کار">
      {sheet && <button type="button" className="sheet-close" onClick={() => setSheet(false)}>بستن راهنما</button>}
      <details open={open || sheet} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>🗺️ نقشه‌ی کار</summary>
        <ol className="map">
          {STEPS.map(([id, ic, title, note, href]) => (
            <li key={id} className={id === now ? 'here' : ''}>
              <a href={href}><span className="dot">{ic}</span><span><b>{title}</b><small>{note}</small></span></a>
            </li>
          ))}
        </ol>
        <div className="tips">
          <b>در این صفحه</b>
          <ul>{tips.map(t => <li key={t}>{t}</li>)}</ul>
        </div>
        <div className="legend">
          <span className="badge P1">اورژانس</span><span className="badge P2">همان روز</span>
          <span className="badge P3">این هفته</span><span className="badge P4">عادی</span>
        </div>
      </details>
    </aside>
  );
}

export default function Guide() {
  return <Suspense fallback={null}><Map /></Suspense>;
}
