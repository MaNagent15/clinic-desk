import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { setAgent, setAutoConfirm, setReminders } from '@/lib/actions.js';
import { reminderSettings } from '@/lib/reminders.js';
import { PageHead } from '../ui.js';

export const dynamic = 'force-dynamic';

// kind: 'switch' = the key below really turns it on/off; 'live' = running in n8n, not controlled by this key yet;
// 'demo' = only a demo page; 'later' = not built yet.
const AGENTS = {
  a1: ['دستیار تلفن', 'پاسخ به تماس‌ها، ۲۴ ساعته. خط تلفن هنوز وصل نیست؛ این کلید ابزارهای تلفن (شناسایی بیمار، تماس برگشتی) را روشن و خاموش می‌کند. نمونه: «نمونه‌ی تماس».', 'switch'],
  a2: ['دستیار اینستاگرام', 'جواب خودکار دایرکت: علامت خطر، جواب‌های تأییدشده، گرفتن اطلاعات نوبت، جواب کلی با ارجاع به ویزیت.', 'live'],
  a3: ['تشخیص اولویت', 'نوع و اولویت هر پیام، اول با قانون‌های علامت خطر و بعد با هوش مصنوعی.', 'live'],
  a4: ['نوبت‌دهی', 'پیشنهاد وقت بر اساس اولویت. خاموش: دستیار نمی‌تواند وقت پیدا کند، رزرو کند یا جابه‌جا کند. پنل برای همکاران همیشه کار می‌کند.', 'switch'],
  a5: ['پیگیری بعد از جراحی', 'پیام‌های روز ۱، ۳، ۷، ۱۴ و ۳۰ بعد از عمل. فهرست بیماران در «پیگیری بعد از عمل» است؛ فرستادن خودکار پیام هنوز ساخته نشده.', 'later'],
  a6: ['هشدار به همکاران', 'هشدار فوری P1/P2 به همکاران. فعلاً فقط پیش‌نمایش در «هشدار به همکاران» و «نمونه‌ی هشدار تلگرام».', 'demo'],
};
const KIND_BADGE = { live: ['فعال', 'okb'], demo: ['نمونه‌ی نمایشی', 'P3'], later: ['هنوز ساخته نشده', 'P4'] };

export default async function AgentsPage() {
  const me = await requireStaff();
  const canEdit = me.role === 'admin';
  const { rows } = await db.query('SELECT agent, enabled, options FROM agent_settings ORDER BY agent');
  const a4 = rows.find(r => r.agent === 'a4');
  const rem = await reminderSettings(db);
  return (
    <>
      <PageHead icon="bot" title="دستیارها" />
      <p className="sub">«فعال» یعنی دستیار الان کار می‌کند. کلید «روشن/خاموش» فقط برای دستیار تلفن و نوبت‌دهی است؛ خاموش یعنی پیام‌ها ثبت می‌شوند و همکاران در صف می‌بینند ولی دستیار کاری نمی‌کند.{!canEdit && ' تغییر کلیدها فقط برای مدیر است.'}</p>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="agents">
          <thead><tr><th>دستیار</th><th>کار</th><th>وضعیت</th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.agent}>
                <td data-l="دستیار"><b>{AGENTS[r.agent][0]}</b></td>
                <td className="small" data-l="کار">{AGENTS[r.agent][1]}</td>
                <td data-l="وضعیت">
                  {AGENTS[r.agent][2] !== 'switch' ? <span className={'badge ' + KIND_BADGE[AGENTS[r.agent][2]][1]}>{KIND_BADGE[AGENTS[r.agent][2]][0]}</span> : (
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
      <div className="card">
        <h2>پیامک یادآوری نوبت</h2>
        <p className="small muted">خاموش (پیش‌فرض): فقط پیامک «نوبت ثبت شد» می‌رود. روشن: چند ساعت قبل از نوبت یک پیامک یادآوری با لینک تأیید یا لغو می‌رود؛ برای هر نوبت فقط یک بار، فقط بین ساعت ۸ تا ۲۰، و فقط برای نوبت تأییدشده. اگر بیمار جواب ندهد: یک پیامک دوم می‌رود (فقط یک بار)، و اگر نزدیک نوبت هنوز جواب نداده، یک کار «باید بگیرید» در «تماس‌ها» ساخته می‌شود؛ به ترتیب فوریت درخواست و بعد زمان درخواست. تماس صوتی خودکار نیست؛ همکار تماس می‌گیرد. هر ۱۰ دقیقه یک زمان‌سنج بیرونی باید «/api/reminders» را صدا بزند. تا درگاه پیامک واقعی وصل نشود، پیام فقط در «پیامک‌ها» دیده می‌شود.</p>
        <form className="inline" action={setReminders}>
          <input type="hidden" name="reminders" value={rem.enabled ? 'off' : 'on'} />
          <span className={'badge ' + (rem.enabled ? 'okb' : 'P4')}>{rem.enabled ? 'روشن' : 'خاموش'}</span>
          {canEdit && <>
            <label>چند ساعت قبل از نوبت{' '}
              <select name="hours" defaultValue={String(rem.hours)}>
                <option value="12">۱۲ ساعت</option><option value="24">۲۴ ساعت (یک روز)</option><option value="48">۴۸ ساعت</option>
              </select>
            </label>
            <label>پیامک دوم بعد از{' '}
              <select name="second" defaultValue={String(rem.secondAfter)}>
                <option value="2">۲ ساعت</option><option value="4">۴ ساعت</option><option value="6">۶ ساعت</option>
              </select>
            </label>
            <label>کار تماس چند ساعت مانده به نوبت{' '}
              <select name="call" defaultValue={String(rem.callBefore)}>
                <option value="2">۲ ساعت</option><option value="3">۳ ساعت</option><option value="4">۴ ساعت</option>
              </select>
            </label>
            <button type="submit">{rem.enabled ? 'خاموش کن' : 'روشن کن'}</button>
          </>}
        </form>
      </div>
    </>
  );
}
