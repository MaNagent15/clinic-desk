import { Vazirmatn } from 'next/font/google';
import './globals.css';
import { currentStaff } from '@/lib/auth.js';
import { logout } from '@/lib/actions.js';
import Live from './Live.js';
import Nav, { MobileBars, RailToggle } from './Nav.js';
import SoundToggle from './SoundToggle.js';
import Icon from './Icon.js';
import { BRAND } from '@/lib/brand.js';
import { allowedFor } from '@/lib/access.js';
import Guide from './Guide.js';
import { db } from '@/lib/db.js';

const font = Vazirmatn({ subsets: ['arabic', 'latin'], display: 'swap' });

export const metadata = {
  metadataBase: new URL(process.env.PUBLIC_URL || 'https://clinic.mangorope.ir'),
  title: 'میز پذیرش کلینیک', description: 'Clinic Desk demo panel (fictional data)',
  icons: { icon: '/images/logo.png?v=2' },
  openGraph: { title: 'دستیار هوشمند پذیرش کلینیک', description: 'نمونه‌ی نمایشی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};

export default async function RootLayout({ children }) {
  const me = await currentStaff();
  const counts = me ? (await db.query(`SELECT
    (SELECT count(*) FROM queue WHERE priority IN ('P1','P2')) AS urgent,
    (SELECT count(*) FROM callbacks WHERE status = 'open') AS callbacks,
    (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'confirmed' AND s.starts_at <= now() AND s.starts_at > now() - interval '3 days') AS toclose,
    (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'proposed' AND s.starts_at > now()) AS proposed,
    (SELECT count(*) FROM sms_log WHERE seen_at IS NULL) AS sms`)).rows[0] : null;
  const allow = me ? await allowedFor(me.role) : [];
  const nums = counts && { urgent: Number(counts.urgent), callbacks: Number(counts.callbacks), proposed: Number(counts.proposed), toclose: Number(counts.toclose), sms: Number(counts.sms) };
  return (
    <html lang="fa" dir="rtl">
      <body className={font.className}>
        {me ? (
          <div className="shell">
            {/* Remember the folded side menu before the first paint, so it does not jump. */}
            <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('clinic_rail')==='1')document.documentElement.dataset.rail='1'}catch(e){}" }} />
            <aside className="side" id="side-menu">
              <div className="brand">
                <img className="brand-mark" src={BRAND.logo} alt="" width="44" height="44" />
                <span className="label">{BRAND.name}<small>{BRAND.tagline}</small></span>
              </div>
              <Nav counts={nums} allow={allow} />
              {me.role !== 'surgeon' && me.role !== 'physio' && <Guide />}
              <div className="who nav-gap">
                <RailToggle />
                <SoundToggle />
                <div className="me"><b>{me.name}</b><span>{me.role_label}</span></div>
                <form action={logout}><button type="submit" className="side-btn logout"><Icon name="logout" size={18} /><span className="label">خروج</span></button></form>
              </div>
            </aside>
            <div className="content">
              <MobileBars counts={nums} brand={BRAND} allow={allow} />
              {allow.includes('/') && <Live />}
              <div className="page-row"><main id="main">{children}</main></div>
            </div>
          </div>
        ) : (
          <main>{children}</main>
        )}
      </body>
    </html>
  );
}
