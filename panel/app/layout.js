import { Vazirmatn } from 'next/font/google';
import './globals.css';
import { currentStaff } from '@/lib/auth.js';
import { logout } from '@/lib/actions.js';
import { ROLE_LABEL } from '@/lib/format.js';
import Live from './Live.js';
import Nav from './Nav.js';
import Guide from './Guide.js';
import MenuButton from './MenuButton.js';
import { db } from '@/lib/db.js';

const font = Vazirmatn({ subsets: ['arabic', 'latin'], display: 'swap' });

export const metadata = {
  title: 'میز پذیرش کلینیک', description: 'Clinic Desk demo panel (fictional data)',
  icons: { icon: '/images/logo.png' },
  openGraph: { title: 'دستیار هوشمند پذیرش کلینیک', description: 'نمونه‌ی نمایشی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};

export default async function RootLayout({ children }) {
  const me = await currentStaff();
  const counts = me ? (await db.query(`SELECT
    (SELECT count(*) FROM queue WHERE priority IN ('P1','P2')) AS urgent,
    (SELECT count(*) FROM callbacks WHERE status = 'open') AS callbacks,
    (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'proposed' AND s.starts_at > now()) AS proposed,
    (SELECT count(*) FROM sms_log WHERE seen_at IS NULL) AS sms`)).rows[0] : null;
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
              <MenuButton />
              <Nav counts={{ urgent: Number(counts.urgent), callbacks: Number(counts.callbacks), proposed: Number(counts.proposed), sms: Number(counts.sms) }} />
              <div className="who nav-gap">
                <b>{me.name}</b>{ROLE_LABEL[me.role]}
                <form action={logout}><button type="submit">خروج</button></form>
              </div>
            </aside>
            <div className="content">
              <Live />
              <div className="page-row"><main>{children}</main><Guide /></div>
            </div>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
