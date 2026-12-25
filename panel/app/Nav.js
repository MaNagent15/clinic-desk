'use client';
// Side menu with groups that fold, and the phone bars (top bar, bottom bar, menu drawer).
// Folding is view-only: the state stays in this browser (localStorage), nothing goes to the database.
import { usePathname } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import Icon from './Icon.js';
import { pageKey, BOTTOM_CANDIDATES } from '../lib/roles.js';

const fa = n => new Intl.NumberFormat('fa-IR').format(n);

// [href, icon, label, key of the count badge]
export const GROUPS = [
  { key: 'today', title: 'کارهای امروز', fixed: true, items: [
    ['/today', 'calendarCheck', 'برنامه‌ی امروز', 'toclose'],
    ['/', 'inbox', 'صندوق ورودی', 'urgent'],
    ['/calls', 'phone', 'تماس‌ها', 'callbacks'],
    ['/approvals', 'calendarCheck', 'تأیید نوبت‌ها', 'proposed'],
  ] },
  { key: 'people', title: 'بیماران و گفتگوها', items: [
    ['/patients', 'users', 'پرونده‌ی بیماران'],
    ['/chats', 'message', 'دایرکت اینستاگرام'],
    ['/sms', 'mail', 'پیامک‌ها', 'sms'],
    ['/followup', 'activity', 'پیگیری بعد از عمل'],
  ] },
  { key: 'plan', title: 'برنامه و گزارش', items: [
    ['/calendar', 'calendar', 'تقویم نوبت‌ها'],
    ['/reports', 'chart', 'گزارش‌ها'],
    ['/agents', 'bot', 'دستیارها'],
    ['/staff', 'userCheck', 'همکاران و نقش‌ها'],
  ] },
  { key: 'demo', title: 'نمایش و دموها', items: [
    ['/alerts', 'bell', 'هشدار به همکاران'],
    ['/demo', 'headphones', 'نمونه‌ی تماس'],
    ['/demo/instagram', 'instagram', 'نمونه‌ی دایرکت'],
    ['/demo/alerts', 'send', 'نمونه‌ی هشدار تلگرام'],
  ] },
];

export function isOn(path, href) {
  if (href === '/') return path === '/' || path.startsWith('/requests');
  if (href.startsWith('/demo')) return path === href;
  return path === href || path.startsWith(href + '/');
}

const STORE = 'clinic_nav';

// Only the items this role needs; a group with nothing left disappears.
function groupsFor(allow) {
  return GROUPS.map(g => ({ ...g, items: g.items.filter(([h]) => allow.includes(pageKey(h))) })).filter(g => g.items.length);
}

function Menu({ counts, allow }) {
  const path = usePathname();
  const groups = groupsFor(allow);
  const small = groups.reduce((n, g) => n + g.items.length, 0) <= 5;     // few items: nothing to fold
  const active = groups.find(g => g.items.some(([h]) => isOn(path, h)))?.key;
  const [open, setOpen] = useState({});            // group key → true/false; missing = closed
  useEffect(() => {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || '{}'); } catch {}
    setOpen(o => ({ ...saved, ...(active ? { [active]: true } : {}) }));
  }, [active]);
  const toggle = key => setOpen(o => {
    const next = { ...o, [key]: !o[key] };
    localStorage.setItem(STORE, JSON.stringify(next));
    return next;
  });

  return (
    <nav className="nav" aria-label="منوی اصلی">
      {groups.map(g => {
        const isOpen = g.fixed || small || !!open[g.key] || (open[g.key] === undefined && g.key === active);
        const sum = g.items.reduce((s, [, , , k]) => s + (k ? counts[k] || 0 : 0), 0);
        return (
          <div key={g.key} className={'nav-group' + (isOpen ? '' : ' closed')}>
            {g.fixed || small
              ? <div className="nav-title">{g.title}</div>
              : (
                <button type="button" className="nav-head" aria-expanded={isOpen} aria-controls={'nav-' + g.key} onClick={() => toggle(g.key)}>
                  <span>{g.title}</span>
                  {!isOpen && sum > 0 && <span className="count" aria-label={`${fa(sum)} مورد`}>{fa(sum)}</span>}
                  <Icon name="chevron" size={16} className="chev" />
                </button>
              )}
            <div className="nav-items" id={'nav-' + g.key}>
              {g.items.map(([href, ic, label, k]) => (
                <a key={href} href={href} className={isOn(path, href) ? 'on' : ''} aria-current={isOn(path, href) ? 'page' : undefined} title={label}>
                  <span className="ic"><Icon name={ic} size={20} /></span><span className="label">{label}</span>
                  {k && counts[k] > 0 && <span className="count">{fa(counts[k])}</span>}
                </a>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

export default function Nav({ counts, allow }) {
  return <Suspense fallback={null}><Menu counts={counts} allow={allow} /></Suspense>;
}

// Desktop: fold the whole side menu to a narrow strip of icons.
export function RailToggle() {
  const [rail, setRail] = useState(false);
  useEffect(() => setRail(document.documentElement.dataset.rail === '1'), []);
  const flip = () => {
    const next = !rail;
    setRail(next);
    document.documentElement.dataset.rail = next ? '1' : '0';
    localStorage.setItem('clinic_rail', next ? '1' : '0');
  };
  return (
    <button type="button" className="rail-btn" onClick={flip} aria-pressed={rail} title={rail ? 'باز کردن منو' : 'جمع کردن منو'}>
      <Icon name="rail" size={18} /><span className="label">{rail ? 'باز کردن منو' : 'جمع کردن منو'}</span>
    </button>
  );
}

// Phone: short top bar, bottom bar with the four busiest pages and «بیشتر», which opens the side menu as a drawer.
function Bars({ counts, brand, allow }) {
  const path = usePathname();
  const BOTTOM = BOTTOM_CANDIDATES.filter(([h]) => allow.includes(h)).slice(0, 4);
  const [open, setOpen] = useState(false);
  const moreRef = useRef(null);
  useEffect(() => {
    const side = document.querySelector('.side');
    side?.classList.toggle('open', open);
    document.body.classList.toggle('drawer-open', open);
    document.querySelectorAll('.page-row, .topbar').forEach(el => { el.inert = open; });   // Tab stays inside the drawer
    if (open) side?.querySelector('a, button')?.focus();
    const onKey = e => { if (e.key === 'Escape' && open) { setOpen(false); moreRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  useEffect(() => { setOpen(false); }, [path]);           // a link was followed: close the drawer
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener('clinic-close-drawer', close);
    return () => window.removeEventListener('clinic-close-drawer', close);
  }, []);

  return (
    <>
      <header className="topbar">
        <a href={allow.includes('/') ? '/' : (BOTTOM[0]?.[0] || '/')} className="topbar-brand"><img src={brand.logo} alt="" width="32" height="32" /><span>{brand.name}</span></a>
        {allow.includes('/') && <a href="/?f=urgent" className="topbar-bell" aria-label={counts.urgent > 0 ? `${fa(counts.urgent)} کار فوری` : 'کارهای فوری'}>
          <Icon name="bell" size={22} />{counts.urgent > 0 && <span className="count">{fa(counts.urgent)}</span>}
        </a>}
      </header>
      {open && <div className="drawer-backdrop" onClick={() => { setOpen(false); moreRef.current?.focus(); }} aria-hidden="true" />}
      <nav className="bottombar" aria-label="میان‌بُرها">
        {BOTTOM.map(([href, ic, label, k]) => (
          <a key={href} href={href} className={isOn(path, href) ? 'on' : ''} aria-current={isOn(path, href) ? 'page' : undefined}>
            <span className="bb-ic"><Icon name={ic} size={24} />{k && counts[k] > 0 && <span className="count">{fa(counts[k])}</span>}</span>
            <span>{label}</span>
          </a>
        ))}
        <button type="button" ref={moreRef} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="side-menu">
          <span className="bb-ic"><Icon name={open ? 'close' : 'menu'} size={24} /></span><span>{open ? 'بستن' : 'بیشتر'}</span>
        </button>
      </nav>
    </>
  );
}

export function MobileBars(props) {
  return <Suspense fallback={null}><Bars {...props} /></Suspense>;
}
