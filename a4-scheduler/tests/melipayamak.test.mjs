// Melipayamak gateway with a fake network: request shape, number format, success and error replies. No real SMS, no account.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { melipayamakGateway as g, localNumber, readReply } from '../../panel/lib/sms-gateways/melipayamak.js';

const ENV = { MELIPAYAMAK_USERNAME: 'u', MELIPAYAMAK_PASSWORD: 'p', MELIPAYAMAK_FROM: '5000' };
const fakeFetch = (status, body, seen = {}) => async (url, opt) => { seen.url = url; seen.opt = opt; return { ok: status < 400, status, text: async () => body }; };

test('numbers: +98 form becomes 09… ; anything else is refused', () => {
  assert.equal(localNumber('+989121234567'), '09121234567');
  assert.equal(localNumber('09121234567'), null);
  assert.equal(localNumber('+14165550101'), null);
  assert.equal(localNumber(null), null);
});

test('replies: a long record id is success; small codes are failures with their meaning', () => {
  assert.deepEqual(readReply('{"Value":"123456789012345678","RetStatus":1,"StrRetStatus":"Ok"}'), { ok: true, ref: '123456789012345678' });
  assert.equal(readReply('{"Value":"2","RetStatus":1}').error, 'melipayamak_2: not enough credit');
  assert.equal(readReply('{"Value":"109"}').error, 'melipayamak_109: allowed IP must be set for the API');
  assert.equal(readReply('{"Value":"0"}').ok, false);
  assert.equal(readReply('<html>oops').error, 'melipayamak_unreadable_reply');
});

test('send: posts the form fields to the documented address and reads the reply', async () => {
  const seen = {}; const real = globalThis.fetch;
  globalThis.fetch = fakeFetch(200, '{"Value":"123456789012345678"}', seen);
  try {
    const r = await g.send({ to: '+989121234567', text: 'سلام' }, ENV);
    assert.deepEqual(r, { ok: true, ref: '123456789012345678' });
    assert.equal(seen.url, 'https://rest.payamak-panel.com/api/SendSMS/SendSMS');
    assert.equal(seen.opt.method, 'POST');
    const form = new URLSearchParams(seen.opt.body.toString());
    assert.equal(form.get('to'), '09121234567'); assert.equal(form.get('from'), '5000'); assert.equal(form.get('text'), 'سلام');
  } finally { globalThis.fetch = real; }
});

test('send: missing settings, bad number, network error and HTTP error give a plain failure and never throw', async () => {
  const real = globalThis.fetch;
  try {
    assert.equal((await g.send({ to: '+989121234567', text: 'x' }, {})).error, 'melipayamak_not_configured');
    assert.equal((await g.send({ to: '123', text: 'x' }, ENV)).error, 'melipayamak_bad_number');
    globalThis.fetch = async () => { throw new Error('boom'); };
    assert.equal((await g.send({ to: '+989121234567', text: 'x' }, ENV)).error, 'melipayamak_unreachable');
    globalThis.fetch = fakeFetch(502, '');
    assert.equal((await g.send({ to: '+989121234567', text: 'x' }, ENV)).error, 'melipayamak_http_502');
  } finally { globalThis.fetch = real; }
});
