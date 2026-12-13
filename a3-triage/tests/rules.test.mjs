// Offline checks of the red-flag rules: phrasings that must hit, and ones that must not.
// Usage: node --test a3-triage/tests/rules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { checkRules } = require('../rules.js');
const redFlags = require('../red-flags.json');

const HIT = [
  ['chest_pain', 'درد قفسه سینه دارم'], ['chest_pain', 'دو روز پیش عمل کردم و الان درد شدید قفسه سینه دارم'],
  ['chest_pain', 'درد شدید در قفسه سینه'], ['chest_pain', 'قفسه سینه‌ام درد می‌کند'], ['chest_pain', 'سینم درد میکنه و قفسه سینه‌ام خیلی درد دارد'],
  ['chest_pain', 'از صبح سینه‌ام تیر می‌کشد'], ['chest_pain', 'I have a bad pain in my chest'],
  ['breathing', 'نفسم بالا نمیاد'], ['breathing', 'نفسم تنگ شده'],
  ['heavy_bleeding', 'خونریزی خیلی زیاد دارم'], ['heavy_bleeding', 'خونریزی زخم بند نمیاد'],
  ['calf_pain_swelling', 'ساق پای چپم خیلی درد می‌کند'], ['wound_problem', 'جای بخیه‌ام قرمز شده'],
];
const MISS = [
  'درد قفسه سینه ندارم', 'قفسه سینه‌ام درد نمی‌کند', 'بدون درد سینه', 'سینه‌ام درد ندارد',
  'زخم قرمز نیست', 'درد زانو دارم. برای عکس قفسه سینه هم باید بیایم؟', 'می‌خواهم برای کنترل زانو نوبت بگیرم',
];

for (const [id, text] of HIT) test(`hits ${id}: ${text}`, () => assert.ok(checkRules(text, redFlags).rule_hits.includes(id), JSON.stringify(checkRules(text, redFlags).hits)));
for (const text of MISS) test(`does not hit: ${text}`, () => assert.deepEqual(checkRules(text, redFlags).rule_hits, []));
