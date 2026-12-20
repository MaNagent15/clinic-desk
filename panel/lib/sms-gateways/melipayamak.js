// Melipayamak gateway (https://www.melipayamak.com). Not used until SMS_GATEWAY=melipayamak and the three values below are in .env:
//   MELIPAYAMAK_USERNAME, MELIPAYAMAK_PASSWORD (or the ApiKey, if the account asks for it: error 110), MELIPAYAMAK_FROM (sender line)
// Request (from the official docs): POST https://rest.payamak-panel.com/api/SendSMS/SendSMS, form-encoded, fields username, password, to, from, text.
// NOT VERIFIED against a real account: the JSON reply shape. The docs only say a send gives a number (the record id, long) and a failure gives a small code.
// So success = a long number (15+ digits) only, anything else is a failure with the code kept. Check the first real send in the SMS log.
const URL_SEND = 'https://rest.payamak-panel.com/api/SendSMS/SendSMS';

// Meanings from the official error table (kept short; shown in the SMS log as "melipayamak_<code>: <meaning>")
const CODES = {
  0: 'wrong username or password', 2: 'not enough credit', 3: 'daily limit reached', 4: 'volume limit reached',
  5: 'sender line not valid', 6: 'system being updated', 7: 'text has a filtered word', 9: 'public lines cannot send through the web service',
  10: 'user not active', 11: 'not sent', 12: 'account documents incomplete', 14: 'text contains a link', 16: 'no recipient',
  17: 'text is empty', 18: 'recipient number not valid', 35: 'number is on the telecom blacklist',
  108: 'IP blocked after failed tries', 109: 'allowed IP must be set for the API', 110: 'ApiKey needed instead of the password',
};

// +989121234567 → 09121234567 (the form the provider takes). Returns null for anything else.
export function localNumber(e164) {
  const m = /^\+98(9\d{9})$/.exec(String(e164 || '').trim());
  return m ? '0' + m[1] : null;
}

export function readReply(body) {
  let j = body;
  if (typeof body === 'string') { try { j = JSON.parse(body); } catch { j = null; } }
  const value = j && (j.Value ?? j.value ?? j.ReturnValue);
  const v = String(value ?? '').trim();
  if (/^\d{15,}$/.test(v)) return { ok: true, ref: v };
  const code = /^\d{1,3}$/.test(v) ? Number(v) : null;
  if (code !== null) return { ok: false, error: `melipayamak_${code}: ${CODES[code] || 'unknown code'}` };
  return { ok: false, error: 'melipayamak_unreadable_reply' };
}

export const melipayamakGateway = {
  name: 'melipayamak',
  async send({ to, text }, env = process.env) {
    const { MELIPAYAMAK_USERNAME: username, MELIPAYAMAK_PASSWORD: password, MELIPAYAMAK_FROM: from } = env;
    if (!username || !password || !from) return { ok: false, error: 'melipayamak_not_configured' };
    const num = localNumber(to);
    if (!num) return { ok: false, error: 'melipayamak_bad_number' };
    let res;
    try {
      res = await fetch(URL_SEND, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ username, password, to: num, from, text }),
        signal: AbortSignal.timeout(10000),
      });
    } catch (e) { return { ok: false, error: 'melipayamak_unreachable' }; }
    if (!res.ok) return { ok: false, error: 'melipayamak_http_' + res.status };
    return readReply(await res.text());
  },
};
