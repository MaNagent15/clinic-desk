import DemoCall from './DemoCall.js';
import { currentStaff } from '@/lib/auth.js';

export const metadata = {
  title: 'نمونه‌ی تماس با دستیار هوشمند پذیرش', description: 'نمایش تعاملی با داده‌ی خیالی',
  openGraph: { title: 'نمونه‌ی تماس با دستیار هوشمند پذیرش', description: 'نمایش تعاملی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};

// Public page: no login, no database, no real data. Everything is scripted in the browser.
export const dynamic = 'force-dynamic';
export default async function DemoPage() {
  // The profit margin is the owner's business: only a logged-in staff member sees it.
  const me = await currentStaff();
  return <DemoCall isOwner={!!me} />;
}
