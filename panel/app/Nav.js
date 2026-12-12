'use client';
import { usePathname } from 'next/navigation';

const ITEMS = [
  ['/', '📥', 'صندوق ورودی'],
  ['/calendar', '📅', 'تقویم نوبت‌ها'],
  ['/agents', '🤖', 'دستیارها'],
  ['/demo', '📞', 'نمونه‌ی تماس'],
];

export default function Nav() {
  const path = usePathname();
  const on = href => (href === '/' ? path === '/' || path.startsWith('/requests') : path.startsWith(href));
  return (
    <nav className="nav">
      {ITEMS.map(([href, ic, label]) => (
        <a key={href} href={href} className={on(href) ? 'on' : ''}><span className="ic">{ic}</span>{label}</a>
      ))}
    </nav>
  );
}
