import { redirect } from 'next/navigation';

// Call-backs moved into the single «تماس‌ها» page; this keeps old links working.
export default function CallbacksPage() { redirect('/calls'); }
