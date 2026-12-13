import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { setAgent, setAutoConfirm } from '@/lib/actions.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

// live: the switch already does something. a1 and a4: the phone tools API refuses their tools when off.
const AGENTS = {
  a1: ['دستیار تلفن', 'پاسخ به تماس‌ها، ۲۴ ساعته (مرحله ۵). خاموش: ابزارهای تلفن (شناسایی بیمار، تماس برگشتی) جواب نمی‌دهند.', true],
  a2: ['دستیار اینستاگرام', 'پاسخ به پیام‌های دایرکت (مرحله ۴)', false],
  a3: ['تشخیص اولویت', 'نوع و اولویت هر پیام. در n8n فعال است ولی این کلید هنوز به آن وصل نیست.', false],
  a4: ['نوبت‌دهی', 'پیشنهاد وقت بر اساس اولویت. خاموش: دستیار نمی‌تواند وقت پیدا کند، رزرو کند یا جابه‌جا کند. پنل برای همکاران همیشه کار می‌کند.', true],
  a5: ['پیگیری بعد از جراحی', 'پیام‌های روز ۱، ۳، ۷، ۱۴، ۳۰ (مرحله ۶)', false],
  a6: ['هشدار به همکاران', 'هشدار P1/P2 به همکاران در تلگرام (مرحله ۶)', false],
};

export default async function AgentsPage() {
  const me = await requireStaff();
  const canEdit = me.role === 'admin';
  const { rows } = await db.query('SELECT agent, enabled, options FROM agent_settings ORDER BY agent');
  const a4 = rows.find(r => r.agent === 'a4');
  return (
    <>
      <PageHead icon="🤖" title="دستیارها" />
      <p className="sub">خاموش یعنی پیام‌ها ثبت می‌شوند ولی پاسخ خودکار داده نمی‌شود و همکاران در صف می‌بینند.{!canEdit && ' تغییر کلیدها فقط برای مدیر است.'}</p>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>دستیار</th><th>کار</th><th>وضعیت</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.agent}>
                <td><b>{AGENTS[r.agent][0]}</b></td>
                <td className="small">{AGENTS[r.agent][1]}</td>
                <td>
                  {!AGENTS[r.agent][2] ? <span className="badge P4">هنوز وصل نیست</span> : (
                  <form className="inline" action={setAgent.bind(null, r.agent)}>
                    <input type="hidden" name="enabled" value={r.enabled ? 'off' : 'on'} />
                    <span className={'badge ' + (r.enabled ? 'okb' : 'P4')}>{r.enabled ? 'روشن' : 'خاموش'}</span>
                    {canEdit && <button type="submit">{r.enabled ? 'خاموش کن' : 'روشن کن'}</button>}
                  </form>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>تأیید خودکار نوبت‌های P4</h2>
        <p className="small muted">خاموش (پیش‌فرض): همه‌ی نوبت‌هایی که دستیار پیشنهاد می‌دهد منتظر تأیید همکاران می‌مانند. روشن: نوبت‌های P4 (کارهای عادی) بدون تأیید قطعی می‌شوند.</p>
        <form className="inline" action={setAutoConfirm}>
          <input type="hidden" name="auto_confirm_p4" value={a4?.options?.auto_confirm_p4 ? 'off' : 'on'} />
          <span className={'badge ' + (a4?.options?.auto_confirm_p4 ? 'okb' : 'P4')}>{a4?.options?.auto_confirm_p4 ? 'روشن' : 'خاموش'}</span>
          {canEdit && <button type="submit">{a4?.options?.auto_confirm_p4 ? 'خاموش کن' : 'روشن کن'}</button>}
        </form>
      </div>
    </>
  );
}
