import { Vazirmatn } from 'next/font/google';
import './globals.css';
import { currentStaff } from '@/lib/auth.js';
import { logout } from '@/lib/actions.js';
import { ROLE_LABEL } from '@/lib/format.js';
import Live from './Live.js';

const font = Vazirmatn({ subsets: ['arabic', 'latin'], display: 'swap' });

export const metadata = { title: 'میز پذیرش کلینیک', description: 'Clinic Desk demo panel (fictional data)' };

export default async function RootLayout({ children }) {
  const me = await currentStaff();
  return (
    <html lang="fa" dir="rtl">
      <body className={font.className}>
        {me && (
          <header className="top">
            <div className="top-in">
              <span className="brand">کلینیک ارتوپدی سرو<small>نسخه‌ی نمایشی، داده‌ی خیالی</small></span>
              <nav className="nav">
                <a href="/">صف درخواست‌ها</a>
                <a href="/calendar">تقویم</a>
                <a href="/agents">عامل‌ها</a>
              </nav>
              <span className="who">
                {me.name} · {ROLE_LABEL[me.role]}
                <form action={logout}><button type="submit">خروج</button></form>
              </span>
            </div>
          </header>
        )}
        {me && <Live />}
        <main>{children}</main>
      </body>
    </html>
  );
}
