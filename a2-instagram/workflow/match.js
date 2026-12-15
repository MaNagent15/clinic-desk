// Picks approved answers for a DM. Plain JS: build.mjs copies it into the n8n Code node.
// Answers about hallux valgus are given only when the message names it, so a question about another
// operation never gets a foot answer. Danger signs are handled before this (A3 priority P1/P2).
function matchAnswers(rawText, type, priority) {
  if (!['P3', 'P4'].includes(priority) || !['question', 'new_appointment', 'other'].includes(type)) return [];
  const t = String(rawText || '').toLowerCase().replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/‌/g, ' ').replace(/\s+/g, ' ');
  const hallux = /هالوکس|هالو کس|والگوس|واگوس|بونیون|قوز (?:کنار )?(?:شست|شصت)|انحراف (?:شست|شصت)|hallux|bunion/.test(t);
  const booking = /نوبت|وقت (?:ویزیت|دکتر|بگیر|می ?خوا|میخوا)|ویزیت (?:می ?خوا|میخوا|بشم)|appointment|book/.test(t)
    && /چطور|چه طور|چجوری|چه جوری|چگونه|بگیرم|بگیریم|می ?خوا|میخوا|میخا|لازم|how|book|want|need/.test(t);
  const address = /آدرس|نشانی|کجا(?:ست| هست| هستید| هستین|یید)|کجایین|address|location/.test(t);
  const hours = /ساعت (?:کار|کاری|ویزیت|پذیرش)|چه ساعت|تا (?:چه )?ساعت|ساعت چند|باز (?:هست|است|هستید|هستین)|کی باز|روزهای کاری|hours|open/.test(t);
  const ids = [];
  if (hallux) {
    if (/چیست|چیه|یعنی چی|what is/.test(t)) ids.push('what_is');
    if (/(?:عمل|جراحی).*(?:چطور|چجوری|چگونه|چقدر طول|چقد طول|چند ساعت|روش)|(?:چطور|چجوری|چگونه|روش).*(?:عمل|جراحی)/.test(t)) ids.push('operation');
    if (/نقاهت|بهبود|کی (?:می ?توانم|میتونم|می ?تونم)|راه (?:برم|رفتن)|استراحت|recovery/.test(t)) ids.push('recovery');
    if (/(?:چی|چه چیز|مدارک).*(?:بیارم|بیاورم|ببرم|همراه|لازم)|bring/.test(t)) ids.push('bring');
    if (/هزینه|قیمت|بیمه|چند(?:ه| تومان| تومن)|cost|price|insurance/.test(t)) ids.push('cost');
    if (/کدام دکتر|کدوم دکتر|چه دکتری|دکتر کی|who/.test(t)) ids.push('who');
  }
  if (address) ids.push('address');
  if (hours) ids.push('hours');
  const picked = ids.slice(0, 3);
  if (booking) picked.push('booking');
  if (hallux && !picked.length) picked.push('who');
  return picked;
}
if (typeof module !== 'undefined') module.exports = { matchAnswers };
