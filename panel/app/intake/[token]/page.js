import { db } from '@/lib/db.js';
import { INTAKE_FIELDS, DOC_KINDS, MAX_BYTES, completion, sizeText } from '@/lib/intake.js';
import { saveIntake, uploadDocument, removeDocument } from './actions.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'پرونده‌ی اولیه‌ی بیمار', robots: { index: false, follow: false }, referrer: 'no-referrer' };

const MSG = {
  saved: ['ok', 'اطلاعات شما ذخیره شد. هر وقت خواستید می‌توانید دوباره اصلاحش کنید.'],
  uploaded: ['ok', 'فایل فرستاده شد.'],
  removed: ['ok', 'فایل حذف شد.'],
  invalid: ['alert', 'این لینک معتبر نیست یا منقضی شده. از کلینیک لینک تازه بخواهید.'],
  no_file: ['alert', 'فایلی انتخاب نشده است.'],
  too_big: ['alert', `حجم فایل بیشتر از ${sizeText(MAX_BYTES)} است.`],
  bad_type: ['alert', 'فقط عکس (JPG یا PNG) و فایل PDF پذیرفته می‌شود.'],
  too_many: ['alert', 'تعداد فایل‌ها به سقف رسیده است. برای بیشتر، با کلینیک تماس بگیرید.'],
  limited: ['alert', 'تعداد درخواست‌ها زیاد شد. کمی بعد دوباره امتحان کنید.'],
  cannot_remove: ['alert', 'این فایل را کلینیک بررسی کرده و دیگر قابل حذف نیست.'],
};
const fa = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

export default async function IntakePage({ params, searchParams }) {
  const { token } = await params;
  const { msg } = await searchParams;
  const { rows: [link] } = /^[A-Za-z0-9_-]{20,64}$/.test(token)
    ? await db.query(`SELECT l.patient_id, l.expires_at, p.first_name FROM patient_upload_links l JOIN patients p ON p.id = l.patient_id
                      WHERE l.token = $1 AND l.revoked_at IS NULL AND l.expires_at > now()`, [token])
    : { rows: [] };
  if (!link) {
    return <main className="intake"><div className="card"><h1>کلینیک ارتوپدی سرو</h1><p className="alert">{MSG.invalid[1]}</p></div></main>;
  }
  const [{ rows: [intake] }, { rows: docs }] = await Promise.all([
    db.query('SELECT * FROM patient_intake WHERE patient_id = $1', [link.patient_id]),
    db.query('SELECT id, kind, note, filename, size_bytes, uploaded_at, reviewed_at FROM patient_documents WHERE patient_id = $1 ORDER BY uploaded_at', [link.patient_id]),
  ]);
  const c = completion(intake, docs.length);
  const left = Math.max(1, Math.ceil((new Date(link.expires_at) - Date.now()) / 86400e3));
  const m = MSG[msg];
  const demo = process.env.DEMO_MODE !== '0';
  return (
    <main className="intake">
      <h1>پرونده‌ی اولیه{link.first_name ? `، ${link.first_name}` : ''}</h1>
      <p className="sub">کلینیک ارتوپدی سرو · این لینک شخصی است، آن را با کسی به اشتراک نگذارید. {fa(left)} روز دیگر اعتبار دارد.</p>
      {demo && <p className="warn">نسخه‌ی نمایشی: اطلاعات و مدارک واقعی نفرستید. فقط داده‌ی خیالی.</p>}
      {m && <div className={m[0]}>{m[1]}</div>}
      <div className="card">
        <b>{fa(c.done)} از {fa(c.total)} بخش کامل است</b>
        <div className="progress"><i style={{ width: `${(c.done / c.total) * 100}%` }} /></div>
        {c.missing.length > 0 && <p className="small muted">مانده: {c.missing.join('، ')}</p>}
      </div>

      <form className="card stack" action={saveIntake.bind(null, token)}>
        <h2>اطلاعات پزشکی</h2>
        {INTAKE_FIELDS.map(([k, label, hint]) => (
          <label key={k}>{label}<textarea name={k} dir="auto" rows={2} maxLength={1500} placeholder={hint} defaultValue={intake?.[k] || ''} /></label>
        ))}
        <label className="check"><input type="checkbox" name="no_documents" defaultChecked={!!intake?.no_documents && docs.length === 0} /> مدرک یا عکسی ندارم</label>
        <div><button type="submit">ذخیره‌ی اطلاعات</button></div>
      </form>

      <section className="card stack">
        <h2>عکس و مدارک</h2>
        <p className="small muted">عکس (JPG یا PNG) و PDF، هر کدام حداکثر {fa(MAX_BYTES / 1048576)} مگابایت. مثل عکس محل درد، MRI، گزارش جراحی یا آزمایش. پزشک این‌ها را قبل از ویزیت می‌بیند. این فایل‌ها توسط هیچ دستیار خودکاری تفسیر نمی‌شوند.</p>
        {docs.map(d => (
          <div key={d.id} className="doc-row">
            <span><b>{DOC_KINDS[d.kind]}</b> · <span dir="ltr">{d.filename}</span> · {fa(sizeText(d.size_bytes))}{d.note && <span className="small muted"> · {d.note}</span>}
              {d.reviewed_at ? <span className="badge okb"> بررسی شد</span> : <span className="badge P4"> منتظر بررسی</span>}</span>
            {!d.reviewed_at && <form action={removeDocument.bind(null, token, d.id)}><button type="submit" className="ghost">حذف</button></form>}
          </div>
        ))}
        <form action={uploadDocument.bind(null, token)} className="stack" encType="multipart/form-data">
          <select name="kind" defaultValue="imaging">{Object.entries(DOC_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <input name="note" dir="auto" maxLength={300} placeholder="توضیح کوتاه (اختیاری)" />
          <input type="file" name="file" accept="image/jpeg,image/png,application/pdf" required />
          <div><button type="submit">فرستادن فایل</button></div>
        </form>
      </section>
      <p className="small muted">این صفحه پزشکی توصیه نمی‌کند. دکتر شما بعد از بررسی مدارک در ویزیت نظر می‌دهد. در شرایط اورژانسی با ۱۱۵ تماس بگیرید.</p>
    </main>
  );
}
