import AlertDemo from './AlertDemo.js';

export const metadata = { title: 'نمونه‌ی هشدار به همکاران', description: 'نمایش تعاملی با داده‌ی خیالی' };

// Public page: scripted, no database, no real Telegram.
export default function Page() {
  return <AlertDemo />;
}
