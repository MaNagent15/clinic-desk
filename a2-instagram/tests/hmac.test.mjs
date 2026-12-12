import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
const { hmacSha256Hex } = createRequire(import.meta.url)('../workflow/hmac.js');

test('matches node:crypto for many sizes, keys and Persian text', () => {
  const msgs = ['', 'a', 'سلام، درد قفسه سینه دارم', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'x'.repeat(1000), JSON.stringify({ a: 1, t: 'نوبت' })];
  for (const key of ['k', 'secret-key', randomBytes(20).toString('hex'), 'k'.repeat(64), 'k'.repeat(100)]) {
    for (const m of msgs) assert.equal(hmacSha256Hex(key, m), createHmac('sha256', key).update(m).digest('hex'));
  }
  const bytes = randomBytes(333);
  assert.equal(hmacSha256Hex('abc', bytes), createHmac('sha256', 'abc').update(bytes).digest('hex'));
});
