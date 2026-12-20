// Patient file: which intake answers count, how complete the file is, and what files we accept.
export const MAX_BYTES = 10 * 1024 * 1024;       // 10 MB per file
export const MAX_DOCS = 15;                      // per patient
export const LINK_DAYS = 7;

export const INTAKE_FIELDS = [
  ['chief_complaint', 'شکایت اصلی', 'مثلاً: درد زانوی راست هنگام دویدن، از چهار ماه پیش'],
  ['prior_surgeries', 'جراحی‌های قبلی', 'چه جراحی، کجا و چه سالی. اگر ندارید بنویسید: ندارم'],
  ['medications', 'داروهای فعلی', 'نام دارو و مقدار. اگر ندارید بنویسید: ندارم'],
  ['allergies', 'حساسیت‌ها', 'دارو یا ماده‌ای که حساسیت دارید. اگر ندارید بنویسید: ندارم'],
  ['conditions', 'بیماری‌های زمینه‌ای', 'مثل دیابت یا فشار خون. اگر ندارید بنویسید: ندارم'],
];
export const DOC_KINDS = { photo: 'عکس', surgery_report: 'گزارش جراحی', imaging: 'تصویربرداری', lab: 'آزمایش', other: 'سایر' };

// { done, total, missing: [labels] }: the five answers plus "at least one file, or «no files»".
export function completion(intake, docCount) {
  const missing = [];
  for (const [k, label] of INTAKE_FIELDS) if (!String(intake?.[k] || '').trim()) missing.push(label);
  if (!docCount && !intake?.no_documents) missing.push('مدارک (عکس یا گزارش)');
  const total = INTAKE_FIELDS.length + 1;
  return { done: total - missing.length, total, missing };
}

// The real type from the first bytes (the name and the type the browser sends are not trusted).
export function sniffType(buf) {
  if (buf.length > 4 && buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

export const cleanName = (name, mime) => {
  const ext = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }[mime];
  const base = String(name || 'file').split(/[\\/]/).pop().replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N}._ -]/gu, '').trim().slice(0, 80) || 'file';
  return `${base}.${ext}`;
};

export const sizeText = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
