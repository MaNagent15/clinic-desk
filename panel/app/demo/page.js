import DemoCall from './DemoCall.js';

export const metadata = {
  title: 'نمونه‌ی تماس با دستیار هوشمند پذیرش', description: 'نمایش تعاملی با داده‌ی خیالی',
  openGraph: { title: 'نمونه‌ی تماس با دستیار هوشمند پذیرش', description: 'نمایش تعاملی با داده‌ی خیالی', images: ['/images/share-card.jpg'] },
};

// Public page: no login, no database, no real data. Everything is scripted in the browser.
export default function DemoPage() {
  return <DemoCall />;
}
