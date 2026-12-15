import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { matchAnswers } = require('../workflow/match.js');
const ids = [...require('../answers.json').answers.map(a => a.id), 'booking'];

const cases = [
  ['هالوکس والگوس چیه؟', ['what_is']],
  ['عمل هالوکس والگوس چطور انجام میشه؟', ['operation']],
  ['نقاهت عمل هالوکس چقدره', ['recovery']],
  ['هزینه عمل بونیون چنده؟', ['cost']],
  ['برای ویزیت هالوکس چی باید بیارم؟', ['bring']],
  ['چطور برای هالوکس والگوس نوبت بگیرم؟', ['booking']],
  ['می‌خواهم برای کنترل زانو نوبت بگیرم', ['booking']],
  ['هالوکس والگوس دارم', ['who']],
  ['عمل زانو چقدر طول می‌کشد؟', []],            // another operation: no foot answer
  ['آدرس کلینیک کجاست؟', ['address']],
  ['کلینیک چه ساعتی باز هست؟', ['hours']],
  ['ساعت کاری و آدرس؟', ['address', 'hours']],
  ['زانو درد دارم', []],                         // general: goes to the AI node
  ['نوبت دارم برای فردا', []],                   // "I have an appointment": not a booking request
];
for (const [text, want] of cases) {
  test(text, () => {
    const got = matchAnswers(text, 'question', 'P4');
    assert.deepEqual(got, want);
    for (const id of got) assert.ok(ids.includes(id));
  });
}
test('no answer for urgent, post-op, complaint or cancel', () => {
  assert.deepEqual(matchAnswers('هالوکس والگوس چیه؟', 'question', 'P2'), []);
  for (const type of ['post_op', 'complaint', 'cancel', 'urgent']) assert.deepEqual(matchAnswers('بعد از عمل هالوکس درد دارم', type, 'P3'), []);
});
