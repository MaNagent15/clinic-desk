import { Vazirmatn } from 'next/font/google';
import './globals.css';
import { currentStaff } from '@/lib/auth.js';
import { logout } from '@/lib/actions.js';
import { ROLE_LABEL } from '@/lib/format.js';
import Live from './Live.js';
import Nav from './Nav.js';

const font = Vazirmatn({ subsets: ['arabic', 'latin'], display: 'swap' });

export const metadata = {
  title: 'میز پذیرش کلینیک', description: 'Clinic Desk demo panel (fictional data)',
  icons: { icon: '/images/logo.png' },
  openGraph: { title: 'دستیار هوشمند پذیرش کلینیک', description: 'نمونه‌ی نمایشی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};

export default async function RootLayout({ children }) {
  const me = await currentStaff();
  return (
    <html lang="fa" dir="rtl">
      <body className={font.className}>
        {me ? (
          <div className="shell">
            <aside className="side">
              <div className="brand">
                <img className="brand-mark" src="/images/logo.png" alt="" />
                <span>کلینیک ارتوپدی سرو<small>نسخه‌ی نمایشی · داده‌ی خیالی</small></span>
              </div>
              <Nav />
              <div className="who nav-gap">
                <b>{me.name}</b>{ROLE_LABEL[me.role]}
                <form action={logout}><button type="submit">خروج</button></form>
              </div>
            </aside>
            <div className="content">
              <Live />
              <main>{children}</main>
            </div>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
