// Display helpers: Persian (Jalali) dates in Tehran time, Persian digits, labels.
const TZ = 'Asia/Tehran';

const fmt = opts => new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: TZ, ...opts });
export const dateTime = d => d ? fmt({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d)) : '—';
export const dateLong = d => fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d));
export const dayLabel = d => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d));
export const time = d => fmt({ hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d));
export const faNum = n => new Intl.NumberFormat('fa-IR').format(n);

// YYYY-MM-DD of a moment, in Tehran
export const tehranDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });

export function waiting(since) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(since)) / 60000));
  if (mins < 60) return `${faNum(mins)} دقیقه`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${faNum(h)} ساعت`;
  return `${faNum(Math.floor(h / 24))} روز`;
}

export const PRIORITY_LABEL = { P1: 'اورژانس', P2: 'همان روز', P3: 'این هفته', P4: 'عادی' };
export const TYPE_LABEL = {
  new_appointment: 'نوبت جدید', reschedule: 'تغییر نوبت', cancel: 'لغو نوبت', question: 'سؤال',
  post_op: 'بعد از جراحی', complaint: 'شکایت', urgent: 'فوری', other: 'سایر',
};
export const STATUS_LABEL = {
  new: 'جدید', in_progress: 'در حال انجام', waiting_patient: 'منتظر بیمار', waitlist: 'لیست انتظار', done: 'بسته شد',
};
export const CHANNEL_LABEL = { phone: 'تلفن', instagram: 'اینستاگرام', web: 'وب', sms: 'پیامک', followup: 'پیگیری' };
export const FLAG_LABEL = {
  new_patient: 'بیمار جدید', identity_unverified: 'هویت تأییدنشده', no_surgery_on_record: 'جراحی ثبت نشده',
  contradicts_history: 'تناقض با سابقه', repeat_downgrades: 'سابقه‌ی کاهش اولویت',
};
export const APPT_TYPE_LABEL = {
  new_consultation: 'مشاوره‌ی جدید', follow_up: 'پیگیری', post_op_check: 'معاینه‌ی بعد از جراحی',
  urgent_review: 'بررسی فوری', physio_session: 'فیزیوتراپی',
};
export const APPT_STATUS_LABEL = { proposed: 'پیشنهادی', confirmed: 'تأییدشده', cancelled: 'لغوشده', done: 'انجام‌شده', no_show: 'نیامد', expired: 'منقضی' };
export const SMS_STATUS_LABEL = { queued: 'در صف', sending: 'در حال ارسال', sent: 'ارسال شد', failed: 'ناموفق', skipped: 'ارسال نشد' };
export const SMS_KIND_LABEL = { booking: 'ثبت نوبت', reminder: 'یادآوری', cancel_notice: 'اطلاع لغو', waitlist_offer: 'پیشنهاد لیست انتظار' };
export const ACTOR_LABEL = { staff: 'همکار', agent: 'دستیار', patient: 'بیمار', system: 'سیستم' };
export const RED_FLAG_LABEL = {
  chest_pain: 'درد قفسه سینه', breathing: 'تنگی نفس', coughing_blood: 'سرفه‌ی خونی', heavy_bleeding: 'خونریزی شدید',
  fainting_confusion: 'غش یا گیجی ناگهانی', one_side_weakness: 'ضعف یک طرف بدن', cold_blue_limb: 'اندام سرد و کبود',
  open_fracture: 'شکستگی باز', fever_after_surgery: 'تب', calf_pain_swelling: 'درد یا ورم ساق', wound_problem: 'مشکل زخم',
  new_numbness: 'بی‌حسی جدید', uncontrolled_pain: 'درد کنترل‌نشده', fall_after_surgery: 'زمین خوردن',
  hip_dislocation_signs: 'علائم دررفتگی لگن', tight_cast: 'گچ تنگ',
};
export const CARE_STATUS_LABEL = { on_track: 'روند عادی', needs_attention: 'نیاز به توجه', urgent: 'فوری', completed: 'تمام شده' };
export const MISSING_LABEL = {
  name: 'نام', date_of_birth: 'تاریخ تولد', phone: 'شماره تماس', reason: 'علت مراجعه', preferred_time: 'زمان دلخواه', body_part: 'محل مشکل',
};
export const ROLE_LABEL = { surgeon: 'جراح', physio: 'فیزیوتراپ', front_desk: 'پذیرش', admin: 'مدیر' };
