import { currentStaff } from '@/lib/auth.js';
import SimInstagram from './SimInstagram.js';

export const metadata = {
  title: 'نمونه‌ی دایرکت اینستاگرام کلینیک', description: 'گفتگو با دستیار هوشمند پذیرش با داده‌ی خیالی',
  openGraph: { title: 'نمونه‌ی دایرکت اینستاگرام کلینیک', description: 'نمونه‌ی نمایشی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};
export const dynamic = 'force-dynamic';

// Public page, like /demo. The chat goes through the real assistant; staff get a link to the same chat in the panel.
export default async function Page() {
  const me = await currentStaff();
  return <SimInstagram isStaff={!!me} />;
}
