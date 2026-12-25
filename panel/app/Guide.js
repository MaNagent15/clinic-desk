'use client';
// «راهنمای پنل» inside the side menu (and so inside the phone drawer). Folded by default. Two parts:
//   ۱. where you are in the daily work (the step of the current page is lit, plus tips for this page)
//   ۲. what P1–P4 mean
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import Icon from './Icon.js';
import { PriorityKey } from './ui.js';

const fa = n => new Intl.NumberFormat('fa-IR').format(n);
const STORE = 'clinic_guide';

const STEPS = [
  ['in', 'پیام یا تماس می‌رسد', 'اینستاگرام، تلفن، پیگیری', '/chats'],
  ['pri', 'اولویت مشخص می‌شود', 'اورژانس ← عادی', '/?f=urgent'],
  ['box', 'در صندوق ورودی می‌نشیند', 'فوری‌ها بالا', '/'],
  ['take', 'یک نفر برمی‌دارد', 'هر کار یک مسئول دارد', '/?f=mine'],
  ['act', 'نوبت یا تماس', 'تأیید با انسان است', '/approvals'],
  ['done', 'بسته و پیگیری', 'هیچ‌کس گم نمی‌شود', '/followup'],
];

// path → [lit step, what to do on this page]
const PAGES = {
  '/': ['box', ['از بالا شروع کنید.', 'روی کارت بزنید تا جزئیات باز شود.', 'خط سبز هر کارت می‌گوید چه کنید.']],
  '/today': ['act', ['چه کسی می‌آید و چه کسی جواب نداده.', 'بعد از ساعت نوبت، «آمد» یا «نیامد» را بزنید.']],
  '/requests': ['take', ['«قدم بعدی» بالای صفحه است.', 'اول درخواست را بردارید.', 'بعد نوبت بدهید یا تماس بگیرید.']],
  '/approvals': ['act', ['وقت و دکتر را بررسی کنید.', '«تأیید نوبت» را بزنید یا با دلیل لغو کنید.']],
  '/calendar': ['act', ['رنگ سبز: تأییدشده؛ آبی: منتظر تأیید.', 'خط‌چین: خالی.']],
  '/chats': ['in', ['گفتگو را از لیست انتخاب کنید.', 'برای جواب دادن، اول «برداشتن گفتگو» را بزنید.']],
  '/calls': ['act', ['زبانه‌ی اول: تماس‌هایی که باید بگیرید.', 'زبانه‌ی دوم: تاریخچه‌ی تماس‌های رسیده.']],
  '/followup': ['done', ['قرمز و نارنجی را اول ببینید.', 'روی بیمار بزنید تا پرونده باز شود.']],
  '/patients': ['done', ['با نام یا تلفن جستجو کنید.']],
  '/alerts': ['pri', ['متن هشداری که به همکاران می‌رود.']],
  '/reports': ['done', ['بالا: نوبت‌ها و حضور؛ بازه را انتخاب کنید.', 'برای اکسل «دانلود فایل» را بزنید.']],
  '/agents': ['in', ['روشن یا خاموش کردن دستیارها (فقط مدیر).']],
};

function GuideMenu() {
  const path = usePathname();
  const f = useSearchParams().get('f');
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setOpen(localStorage.getItem(STORE) === '1'); } catch {} }, []);
  const toggle = () => setOpen(o => { try { localStorage.setItem(STORE, o ? '0' : '1'); } catch {} return !o; });
  const key = '/' + (path.split('/')[1] || '');
  const [lit, tips] = PAGES[key] || PAGES['/'];
  const now = key === '/' && f === 'urgent' ? 'pri' : key === '/' && f === 'mine' ? 'take' : lit;

  return (
    <div className="nav-group guide-group">
      <button type="button" className="side-btn" aria-expanded={open} aria-controls="guide-body" onClick={toggle} title="راهنمای پنل">
        <Icon name="help" size={20} /><span className="label">راهنمای پنل</span>
        <Icon name="chevron" size={16} className="chev" />
      </button>
      {open && (
        <div className="gd-body" id="guide-body">
          <details className="gd-part" open>
            <summary>۱. الان در کدام مرحله‌ای؟<Icon name="chevron" size={16} className="chev" /></summary>
            <ol className="gd-steps">
              {STEPS.map(([id, title, note, href], i) => (
                <li key={id} className={id === now ? 'here' : ''}>
                  <a href={href} aria-current={id === now ? 'step' : undefined}><span className="n">{fa(i + 1)}</span><span><b>{title}</b><small>{note}</small></span></a>
                </li>
              ))}
            </ol>
            <div className="gd-tips"><b>در این صفحه</b><ul>{tips.map(t => <li key={t}>{t}</li>)}</ul></div>
          </details>
          <details className="gd-part">
            <summary>۲. P1 تا P4 یعنی چه؟<Icon name="chevron" size={16} className="chev" /></summary>
            <PriorityKey />
          </details>
        </div>
      )}
    </div>
  );
}

export default function Guide() {
  return <Suspense fallback={null}><GuideMenu /></Suspense>;
}
