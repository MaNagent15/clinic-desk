'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

// [href, icon, label, colour, key of the count badge]
const GROUPS = [
  ['کارهای امروز', [
    ['/', '📥', 'صندوق ورودی', 'green'],
    ['/?f=urgent', '🚨', 'فوری‌ها', 'red', 'urgent'],
    ['/?f=mine', '🙋', 'کارهای من', 'teal'],
    ['/callbacks', '📲', 'تماس برگشتی', 'orange', 'callbacks'],
    ['/approvals', '✅', 'تأیید نوبت‌ها', 'blue', 'proposed'],
  ]],
  ['بیماران', [
    ['/patients', '👥', 'پرونده‌ی بیماران', 'purple'],
    ['/chats', '💬', 'دایرکت اینستاگرام', 'pink'],
    ['/calls', '☎️', 'تماس‌ها', 'teal'],
    ['/followup', '🩹', 'پیگیری بعد از عمل', 'orange'],
  ]],
  ['برنامه و گزارش', [
    ['/calendar', '📅', 'تقویم نوبت‌ها', 'blue'],
    ['/sms', '✉️', 'پیامک‌ها', 'teal', 'sms'],
    ['/reports', '📊', 'گزارش‌ها', 'purple'],
  ]],
  ['دستیارها و نمایش', [
    ['/agents', '🤖', 'دستیارها', 'green'],
    ['/alerts', '🔔', 'هشدار به همکاران', 'red'],
    ['/demo', '🎧', 'نمونه‌ی تماس', 'pink'],
    ['/demo/instagram', '📷', 'نمونه‌ی دایرکت اینستاگرام', 'purple'],
    ['/demo/alerts', '✈️', 'نمونه‌ی هشدار تلگرام', 'blue'],
  ]],
];

function Links({ counts }) {
  const path = usePathname();
  const f = useSearchParams().get('f');
  const on = href => {
    const [p, q] = href.split('?f=');
    if (p === '/') return (path === '/' && (f || undefined) === q) || (!q && path.startsWith('/requests'));
    if (p === '/demo') return path === '/demo';
    if (p === '/demo/instagram') return path === '/demo/instagram';
    return path.startsWith(p);
  };
  return (
    <nav className="nav">
      {GROUPS.map(([title, items]) => (
        <div key={title} className="nav-group">
          <div className="nav-title">{title}</div>
          {items.map(([href, ic, label, tone, key]) => (
            <a key={href} href={href} className={on(href) ? 'on' : ''}>
              <span className={'ic tone-' + tone}>{ic}</span>{label}
              {key && counts[key] > 0 && <span className="count">{new Intl.NumberFormat('fa-IR').format(counts[key])}</span>}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}

export default function Nav({ counts }) {
  return <Suspense fallback={null}><Links counts={counts} /></Suspense>;
}
