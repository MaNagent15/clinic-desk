import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../workflow/flow.js');
const cfg = require('../workflow/config.json');
const answers = Object.fromEntries(require('../answers.json').answers.map(a => [a.id, a.text]));
const base = { prefix: cfg.clinic_prefix, replies: cfg.replies, answers, patient: { first_name: 'علی', last_name: 'رضایی', dob: '1986-07-11' }, now: new Date('2026-12-14T00:00:00Z') };

test('Jalali to Gregorian', () => {
  assert.deepEqual(F.jalaliToGregorian(1365, 4, 20), [1986, 7, 11]);
  assert.deepEqual(F.jalaliToGregorian(1403, 1, 1), [2024, 3, 20]);
  assert.deepEqual(F.jalaliToGregorian(1400, 12, 29), [2022, 3, 20]);
});
test('birth dates', () => {
  assert.equal(F.parseDob('۱۳۶۵/۰۴/۲۰', base.now).iso, '1986-07-11');
  assert.equal(F.parseDob('1365-4-20', base.now).iso, '1986-07-11');
  assert.equal(F.parseDob('20/04/1365', base.now).iso, '1986-07-11');
  assert.equal(F.parseDob('1986/07/11', base.now).iso, '1986-07-11');
  assert.equal(F.parseDob('۱۳۶۵۰۴۲۰', base.now).iso, '1986-07-11');
  for (const bad of ['فردا', '1365/13/20', '1365/07/32', '2031/01/01', '1986/02/30', '25']) assert.equal(F.parseDob(bad, base.now), null, bad);
});
test('phones', () => {
  assert.equal(F.parsePhone('۰۹۱۲۱۲۳۴۵۶۷').phone, '+989121234567');
  assert.equal(F.parsePhone('0912 123 4567').phone, '+989121234567');
  assert.equal(F.parsePhone('+98 912 123 4567').phone, '+989121234567');
  assert.equal(F.parsePhone('+1 (416) 555-0100').phone, '+14165550100');
  for (const bad of ['۱۲۳', 'زنگ بزنید', '09121']) assert.equal(F.parsePhone(bad), null, bad);
});
test('names', () => {
  assert.deepEqual(F.parseName('علی رضایی'), { first_name: 'علی', last_name: 'رضایی' });
  assert.deepEqual(F.parseName('محمد علی کریمی.'), { first_name: 'محمد علی', last_name: 'کریمی' });
  for (const bad of ['علی', '09121234567', 'علی ۱۲', '']) assert.equal(F.parseName(bad), null, bad);
});

test('booking: asks the questions in order, name only once', () => {
  let p = F.planReply({ ...base, text: 'می‌خواهم نوبت بگیرم', type: 'new_appointment', priority: 'P4', agentTexts: [], found: ['booking'] });
  assert.ok(p.text.startsWith(cfg.clinic_prefix) && p.text.includes('نام و نام خانوادگی خود را بنویسید'));
  const asked = p.text;
  p = F.planReply({ ...base, text: 'علی رضایی', agentTexts: [asked, 'x'] });
  assert.ok(!p.text.includes('کلینیک ارتوپدی سرو') && p.text.includes('تاریخ تولد') && p.patch.first_name === 'علی');
  p = F.planReply({ ...base, text: '۱۳۶۵/۰۴/۲۰', agentTexts: [p.text, asked] });
  assert.ok(p.text.includes('شماره تماس') && p.patch.dob === '1986-07-11');
  p = F.planReply({ ...base, text: '09121234567', agentTexts: [p.text] });
  assert.ok(p.finalize && p.text.includes('ثبت شد') && p.patch.phone === '+989121234567' && p.summary.includes('علی رضایی'));
});
test('booking: wrong answer asks again, then hands over', () => {
  let p = F.planReply({ ...base, text: 'نمیدونم', agentTexts: [F.ASK.dob] });
  assert.ok(p.text.includes('تاریخ تولد') && !p.handoff);
  p = F.planReply({ ...base, text: 'باز هم نه', agentTexts: [p.text, F.ASK.dob] });
  assert.ok(p.handoff && p.text.includes('تماس'));
});
test('a question in the middle of the booking is not taken as an answer', () => {
  const p = F.planReply({ ...base, text: 'آدرس کلینیک کجاست؟', isQuestion: true, type: 'question', priority: 'P4', agentTexts: [F.ASK.dob], found: ['address'] });
  assert.ok(p.text.includes('آدرس') && !p.finalize && !p.patch.dob);
});
test('danger always wins, even in the middle of the booking', () => {
  const p = F.planReply({ ...base, text: 'درد شدید قفسه سینه دارم', type: 'urgent', priority: 'P1', agentTexts: [F.ASK.phone] });
  assert.ok(p.text.includes('۱۱۵') && !p.finalize);
});
test('clinic name only in the first reply', () => {
  const a = F.planReply({ ...base, text: 'آدرس؟', type: 'question', priority: 'P4', agentTexts: [], found: ['address'] });
  const b = F.planReply({ ...base, text: 'ساعت کار؟', type: 'question', priority: 'P4', agentTexts: ['x'], found: ['hours'] });
  assert.ok(a.text.startsWith('کلینیک ارتوپدی سرو:') && !b.text.includes('کلینیک ارتوپدی سرو:'));
});
test('general question goes to the AI node, nothing else does', () => {
  assert.ok(F.planReply({ ...base, text: 'زانو درد دارم', type: 'other', priority: 'P3', agentTexts: [], found: [] }).needs_ai);
  assert.ok(!F.planReply({ ...base, text: 'نوبتم را کنسل کنید', type: 'cancel', priority: 'P4', agentTexts: [], found: [] }).needs_ai);
  assert.ok(!F.planReply({ ...base, text: 'بعد از عمل تب دارم', type: 'post_op', priority: 'P3', agentTexts: [], found: [] }).needs_ai);
  assert.ok(!F.planReply({ ...base, text: 'x', type: 'question', priority: null, agentTexts: [], found: [] }).needs_ai);
});
test('AI answer: always the referral, bad content is dropped', () => {
  const plan = F.planReply({ ...base, text: 'زانو درد دارم', type: 'other', priority: 'P3', agentTexts: [], found: [] });
  const ok = F.finishAi(plan, 'درد زانو دلایل متفاوتی می‌تواند داشته باشد و فقط با معاینه می‌توان علت را مشخص کرد.');
  assert.ok(ok.ai_used && ok.text.startsWith('کلینیک ارتوپدی سرو:') && ok.text.includes(F.AI_REFER) && ok.text.includes('نوبت'));
  assert.ok(F.cleanAiAnswer('درد زانو دلایل مختلفی دارد و بررسی‌های تکمیلی لازم است. از تاریخ شروع درد مهم است برای معاینه.'), 'whole words only');
  for (const bad of ['روزی دو بار قرص ایبوپروفن بخورید تا درد کم شود و بعد استراحت کنید.', 'شما دچار آرتروز هستید و باید درمان شوید فوراً.', 'short', 'You should rest and apply ice to the knee for a few days at home please.', '']) {
    const r = F.finishAi(plan, bad);
    assert.ok(!r.ai_used && r.text === plan.text, bad);
  }
});

test('a chat taken over by staff: the assistant is silent, except for a danger sign', () => {
  for (const [text, extra] of [['ساعت کاری چیست؟', { found: ['hours'], priority: 'P4' }], ['علی رضایی', { agentTexts: [F.ASK.name] }], ['زانو درد دارم', { priority: 'P3', type: 'question' }], ['درد دارم', { priority: 'P2' }]]) {
    const p = F.planReply({ ...base, held: true, text, ...extra });
    assert.equal(p.text, '', text);
    assert.equal(p.silent, true, text);
    assert.equal(p.needs_ai, false, text);
  }
  const p1 = F.planReply({ ...base, held: true, text: 'درد قفسه سینه', priority: 'P1' });
  assert.ok(p1.text.includes('۱۱۵'));
});
