import { currentStaff } from '@/lib/auth.js';
import { allowedFor } from '@/lib/access.js';
import { firstAllowed } from '@/lib/roles.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

export default async function NoAccess() {
  const me = await currentStaff();
  const home = me ? firstAllowed(await allowedFor(me.role)) : null;
  return (
    <>
      <PageHead icon="alert" tone="orange" title="به این صفحه دسترسی ندارید" sub="مدیر می‌تواند دسترسی هر نقش را در «همکاران و نقش‌ها» تغییر بدهد." />
      {home && <a className="btn primary" href={home}>برگشت به صفحه‌ی اصلی من</a>}
    </>
  );
}
