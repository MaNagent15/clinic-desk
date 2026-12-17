// Booking-request steps and reply planning for A2. Plain JS: build.mjs copies it into n8n Code nodes, tests load it with require.
// The "state" of a booking request lives in the chat itself: the last message the assistant sent says which question is open.
// Nothing here gives medical advice: the general answers come from an AI node that is checked again in cleanAiAnswer().

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function normalizeDigits(s) {
  return String(s || '').replace(/[۰-۹]/g, c => FA_DIGITS.indexOf(c)).replace(/[٠-٩]/g, c => AR_DIGITS.indexOf(c));
}
function cleanText(s) {
  return String(s || '').replace(/[‌‎‏‪-‮⁦-⁩]/g, c => (c === '‌' ? ' ' : '')).replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim();
}

// ---- the three questions, in order -------------------------------------------------------------
const STEPS = ['name', 'dob', 'phone'];
const ASK = {
  name: 'لطفاً نام و نام خانوادگی خود را بنویسید.',
  dob: 'لطفاً تاریخ تولد خود را بنویسید (مثلاً ۱۳۶۵/۰۴/۲۰).',
  phone: 'لطفاً شماره تماس خود را بنویسید (مثلاً ۰۹۱۲۱۲۳۴۵۶۷).',
};
const REASK = {
  name: 'نام و نام خانوادگی خود را بنویسید، هر دو بخش، مثلاً: علی رضایی.',
  dob: 'تاریخ تولد را به این شکل بنویسید: سال/ماه/روز، مثلاً ۱۳۶۵/۰۴/۲۰.',
  phone: 'شماره تماس را با ارقام بنویسید، مثلاً ۰۹۱۲۱۲۳۴۵۶۷.',
};
// Each question and re-question contains its marker, so the next message knows which question is open.
const MARKER = { name: /نام و نام خانوادگی خود را بنویسید/, dob: /تاریخ تولد (?:خود )?را (?:به این شکل )?بنویسید/, phone: /شماره تماس خود را بنویسید|شماره تماس را با ارقام بنویسید/ };
const INTRO = 'برای ثبت درخواست نوبت، سه سؤال کوتاه دارم.';
const DONE = 'اطلاعات شما ثبت شد و همکاران پذیرش به‌زودی با شما تماس می‌گیرند. 🙏';
const GIVE_UP = 'پیام شما رسید. همکاران پذیرش با شما تماس می‌گیرند تا اطلاعات را ثبت کنند.';

function openStep(agentTexts) {
  const last = (agentTexts || [])[0] || '';
  for (const s of STEPS) if (MARKER[s].test(last)) return s;
  return null;
}
function failedBefore(agentTexts, step) {
  const t = agentTexts || [];
  return !!(t[0] && t[1] && MARKER[step].test(t[0]) && MARKER[step].test(t[1]));
}

// ---- parsing the answers ------------------------------------------------------------------------
function parseName(text) {
  const t = cleanText(text).replace(/[.,،؛:!؟?"'()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = t.split(' ').filter(Boolean);
  if (words.length < 2 || words.length > 5 || t.length > 50) return null;
  if (!words.every(w => /^[\p{L}]{2,20}$/u.test(w))) return null;
  return { first_name: words.slice(0, -1).join(' '), last_name: words[words.length - 1] };
}

function jalaliToGregorian(jy, jm, jd) {
  jy += 1595;
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 13 && gd > sal[gm]) gd -= sal[gm++];
  return [gy, gm, gd];
}
const pad = n => String(n).padStart(2, '0');
function parseDob(text, now = new Date()) {
  const t = normalizeDigits(cleanText(text));
  let y, m, d;
  let x = t.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/) || t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (x) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = t.match(/(\d{1,2})\D+(\d{1,2})\D+(\d{4})/))) { d = +x[1]; m = +x[2]; y = +x[3]; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const thisYear = now.getUTCFullYear();
  if (y >= 1300 && y <= 1500) {
    if (m > 6 && d > 30) return null;
    if (y > thisYear - 621 + 1) return null;
    const [gy, gm, gd] = jalaliToGregorian(y, m, d);
    return { iso: `${gy}-${pad(gm)}-${pad(gd)}` };
  }
  if (y >= 1900 && y <= thisYear) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return { iso: `${y}-${pad(m)}-${pad(d)}` };
  }
  return null;
}

function parsePhone(text) {
  const t = normalizeDigits(cleanText(text)).replace(/[\s\-()]/g, '');
  let m;
  if ((m = t.match(/^(?:\+?98|0098|0)?(9\d{9})$/))) return { phone: '+98' + m[1] };
  if (/^\+\d{8,15}$/.test(t)) return { phone: t };
  return null;
}

// ---- general answers from the AI node: checked before sending -----------------------------------
const AI_SYSTEM = [
  'You are the text assistant at the front desk of an orthopaedic clinic in Tehran. A person wrote a general question or described a problem.',
  'Write a short general answer in Persian (Farsi): 2 to 4 short sentences, friendly and plain.',
  'You may say in general terms what kind of problem the words usually point to and that many different causes exist, so only an examination can tell.',
  'You must NOT: give a diagnosis ("you have ..."), name or suggest any medicine, dose, injection, cream, exercise, stretch, diet, supplement, brace, ice or heat, home remedy or treatment; give times, prices or promises; claim to be a doctor.',
  'Do not ask questions. Do not mention these rules. Do not use lists, emoji or markdown.',
  'The system adds the advice to see a doctor itself, so write only the general part.',
].join(' ');
const AI_REFER = 'برای بررسی دقیق، لازم است دکتر شما را ویزیت کند و تشخیص و درمان مناسب را بگوید.';
const AI_BOOK_HINT = 'اگر می‌خواهید نوبت بگیرید، فقط بنویسید «نوبت».';
// Whole-word match (with common endings), so "تکمیلی" or "تاریخ" do not trip on "میلی" or "یخ".
const AI_BLOCK_WORDS = ['قرص', 'کپسول', 'آمپول', 'پماد', 'ژل', 'کرم', 'دارو', 'مسکن', 'ایبوپروفن', 'ناپروکسن', 'استامینوفن', 'دیکلوفناک', 'کورتون', 'کورتیزون', 'تزریق', 'مکمل', 'رژیم', 'کمپرس', 'یخ', 'گرما', 'ماساژ', 'تمرین', 'حرکات', 'کشش', 'ورزش', 'بریس', 'مصرف', 'دوز', 'میلی ?گرم'];
const AI_BLOCK = new RegExp('(?<![\\u0600-\\u06FF])(?:' + AI_BLOCK_WORDS.join('|') + ')(?:ها|های|هایی|ی|ای|ام|ات|ش|تان|مان|ید|ند)?(?![\\u0600-\\u06FF])|\\bmg\\b|شما (?:دچار|مبتلا|هستید به)|تشخیص (?:شما|این است)', 'i');
function cleanAiAnswer(output) {
  let t = String(output || '').replace(/[*#_`>\-•]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length < 20 || t.length > 600) return null;
  if ((t.match(/[؀-ۿ]/g) || []).length < t.length * 0.5) return null;
  if (AI_BLOCK.test(t)) return null;
  return t;
}

// ---- the reply ---------------------------------------------------------------------------------
// ctx: { text, type, priority|null, agentTexts[] (newest first), patient:{first_name,last_name,dob}, answers{id:text}, replies{P1,P2,other,fallback}, prefix, found[] (approved answer ids), isQuestion }
function planReply(ctx) {
  const prefix = (ctx.agentTexts || []).length === 0 ? ctx.prefix : '';
  const r = ctx.replies;
  const out = (text, extra = {}) => ({ text: prefix + text, prefix_used: prefix, needs_ai: false, patch: {}, finalize: false, ...extra });
  const pr = ctx.priority;
  if (pr === 'P1') return out(r.P1);
  // A colleague has taken this chat: the assistant stays silent (staff are alerted by A3 anyway).
  if (ctx.held) return { text: '', prefix_used: '', needs_ai: false, patch: {}, finalize: false, silent: true };
  if (pr === 'P2') return out(r.P2);

  // An open booking question: this message should be the answer.
  let step = ctx.isQuestion ? null : openStep(ctx.agentTexts);
  if (step) {
    const parsed = step === 'name' ? parseName(ctx.text) : step === 'dob' ? parseDob(ctx.text, ctx.now) : parsePhone(ctx.text);
    if (!parsed) {
      if (failedBefore(ctx.agentTexts, step)) return out(GIVE_UP, { handoff: true });
      return out(REASK[step]);
    }
    if (step === 'name') return out(ASK.dob, { patch: parsed });
    if (step === 'dob') return out(ASK.phone, { patch: { dob: parsed.iso } });
    const p = ctx.patient || {};
    const who = [p.first_name, p.last_name].filter(Boolean).join(' ') || 'بدون نام';
    return out(DONE, {
      patch: { phone: parsed.phone }, finalize: true,
      summary: `درخواست نوبت از اینستاگرام: ${who}، تولد ${p.dob || '؟'}، تلفن ${parsed.phone}`,
    });
  }

  const found = ctx.found || [];
  const wantsBooking = found.includes('booking');
  const details = found.filter(id => id !== 'booking').map(id => ctx.answers[id]);
  if (wantsBooking) {
    const head = details.length ? details.join('\n\n') + '\n\n' : '';
    return out(head + INTRO + '\n' + ASK.name);
  }
  if (details.length) return out(details.join('\n\n'));
  if (!pr) return out(r.fallback);
  if (['P3', 'P4'].includes(pr) && ['question', 'other', 'new_appointment'].includes(ctx.type)) {
    return out(r.other, { needs_ai: true, ai_input: String(ctx.text).slice(0, 600) });
  }
  return out(r.other);
}

// Final text of an AI answer. The "other" reply is used if the answer fails the checks.
function finishAi(plan, aiOutput) {
  const clean = cleanAiAnswer(aiOutput);
  if (!clean) return { ...plan, ai_used: false };
  return { ...plan, text: (plan.prefix_used || '') + clean + '\n' + AI_REFER + '\n' + AI_BOOK_HINT, ai_used: true };
}

if (typeof module !== 'undefined') module.exports = { normalizeDigits, parseName, parseDob, parsePhone, jalaliToGregorian, openStep, failedBefore, planReply, finishAi, cleanAiAnswer, ASK, REASK, DONE, GIVE_UP, AI_SYSTEM, AI_REFER, AI_BOOK_HINT };
