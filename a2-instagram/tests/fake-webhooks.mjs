// Sends signed fake Zernio webhooks to the live n8n workflow and checks what reached the database.
// Fictional data only. Cleans up its own rows. Usage: node a2-instagram/tests/fake-webhooks.mjs
import { readFileSync } from 'fs';
import { createHmac, randomBytes } from 'crypto';
import pg from '../../panel/node_modules/pg/lib/index.js';

const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const db = new pg.Client({ connectionString: env.DATABASE_URL }); await db.connect();
const sender = '99' + randomBytes(5).toString('hex');            // fake Instagram sender id
const conv = 'fake-conv-' + randomBytes(4).toString('hex');
const post = async (payload, secret = env.ZERNIO_WEBHOOK_SECRET, forceSig) => {
  const raw = JSON.stringify(payload);
  const r = await fetch(env.ZERNIO_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-zernio-signature': forceSig ?? createHmac('sha256', secret).update(raw).digest('hex') }, body: raw });
  return r.status;
};
const msg = (text, over = {}) => ({
  id: 'evt-' + randomBytes(4).toString('hex'), event: 'message.received', timestamp: new Date().toISOString(),
  message: { id: 'm-' + randomBytes(4).toString('hex'), conversationId: conv, platform: 'instagram', platformMessageId: 'pm-' + randomBytes(5).toString('hex'),
    direction: 'incoming', text, sender: { id: sender, username: 'fake_user' }, sentAt: new Date().toISOString(), ...over },
  conversation: { id: conv }, account: { accountId: env.ZERNIO_ACCOUNT_ID },
});
const wait = ms => new Promise(r => setTimeout(r, ms));
const count = async sql => Number((await db.query(sql, [conv])).rows[0].n);
const inConv = "SELECT count(*) n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.external_ref = $1 AND m.direction = 'incoming'";
const results = [];
const check = (name, ok, extra = '') => { results.push(ok); console.log(ok ? 'PASS' : 'FAIL', name, extra); };

const outs = async () => (await db.query("SELECT text FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.direction='outgoing' ORDER BY sent_at", [conv])).rows.map(r => r.text);
// Sends a message and waits until the assistant's next reply is stored. Returns { text, ms }.
const say = async (text, over) => {
  const before = (await outs()).length, t0 = Date.now();
  const st = await post(msg(text, over));
  for (let i = 0; i < 70; i++) {
    await wait(500);
    const o = await outs();
    if (o.length > before) return { status: st, text: o[o.length - 1], ms: Date.now() - t0 };
  }
  return { status: st, text: null, ms: Date.now() - t0 };
};
const PREFIX = 'کلینیک ارتوپدی سرو';
const phone = '0912' + String(Math.floor(1000000 + Math.random() * 8999999));

check('wrong signature → 401', (await post(msg('CLINIC-TEST سلام'), null, 'deadbeef')) === 401);
check('signed with another secret → 401', (await post(msg('CLINIC-TEST سلام'), 'not-the-secret')) === 401);
check('no test phrase in a new chat → nothing stored', (await post(msg('آدرس کلینیک کجاست؟'))) === 200 && (await wait(4000), (await count(inConv)) === 0));
check('other account → nothing stored', (await post({ ...msg('CLINIC-TEST سلام'), account: { accountId: 'someone-else' } })) === 200 && (await wait(3000), (await count(inConv)) === 0));
check('outgoing message ignored', (await post(msg('CLINIC-TEST سلام', { direction: 'outgoing' })) === 200) && (await wait(3000), (await count(inConv)) === 0));

let r = await say('‏CLINIC-TEST آدرس کلینیک کجاست؟');
check('opening message (with a hidden mark in front) → address, clinic name once', r.text && r.text.startsWith(PREFIX) && r.text.includes('ولیعصر'), `${r.ms} ms`);
const dup = msg('CLINIC-TEST تکراری'); await post(dup); await post(dup); await wait(6000);
check('same message twice → one stored', (await count("SELECT count(*) n FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.text='تکراری'")) === 1);
r = await say('ساعت کاری کلینیک چطوره؟');
check('next question WITHOUT the phrase → hours, no clinic name', r.text && r.text.includes('پنجشنبه') && !r.text.includes(PREFIX), `${r.ms} ms`);

r = await say('می‌خوام نوبت بگیرم');
check('booking: asks for the full name', r.text && r.text.includes('نام و نام خانوادگی خود را بنویسید') && !r.text.includes(PREFIX), `${r.ms} ms`);
r = await say('علی');
check('booking: one word → asks again', r.text && r.text.includes('هر دو بخش'), `${r.ms} ms`);
r = await say('علی رضایی');
check('booking: name → asks birth date', r.text && r.text.includes('تاریخ تولد'), `${r.ms} ms (no triage call)`);
r = await say('۱۳۶۵/۰۴/۲۰');
check('booking: birth date → asks phone', r.text && r.text.includes('شماره تماس'), `${r.ms} ms`);
r = await say(phone);
check('booking: phone → confirmation', r.text && r.text.includes('اطلاعات شما ثبت شد'), `${r.ms} ms`);
const pat = (await db.query("SELECT p.first_name, p.last_name, p.date_of_birth::text d, p.phone FROM patients p JOIN conversations c ON c.patient_id=p.id WHERE c.external_ref=$1", [conv])).rows[0];
check('patient record updated', pat && pat.first_name === 'علی' && pat.last_name === 'رضایی' && pat.d === '1986-07-11' && pat.phone === '+98' + phone.slice(1), JSON.stringify(pat));
const rq = (await db.query("SELECT r.type, r.summary FROM requests r JOIN events e ON e.id=r.event_id JOIN conversations c ON c.id=e.conversation_id WHERE c.external_ref=$1 ORDER BY r.created_at", [conv])).rows;
const bk = rq.filter(x => x.type === 'new_appointment');
check('one booking request with the details; the 4 answers made no extra requests', bk.length === 1 && bk[0].summary.includes('علی رضایی') && rq.length === 4, JSON.stringify(rq.map(x => x.type)));
check('call-back created', (await count("SELECT count(*) n FROM callbacks WHERE patient_id IN (SELECT patient_id FROM conversations WHERE external_ref=$1)")) === 1);

r = await say('زانو درد دارم');
check('general question → general answer + referral + booking hint', r.text && r.text.includes('دکتر شما را ویزیت کند') && r.text.includes('«نوبت»'), `${r.ms} ms · ${(r.text || '').slice(0, 90).replace(/\n/g, ' ')}`);
r = await say('دو روز پیش عمل کردم و الان درد شدید قفسه سینه دارم و نفسم بالا نمی‌آید');
check('danger message → call 115', r.text && r.text.includes('۱۱۵'), `${r.ms} ms`);
const pr = (await db.query("SELECT r.priority FROM requests r JOIN events e ON e.id=r.event_id JOIN conversations c ON c.id=e.conversation_id WHERE c.external_ref=$1 ORDER BY r.created_at DESC LIMIT 1", [conv])).rows[0];
check('danger message → P1 request', pr && pr.priority === 'P1');
r = await say('عمل هالوکس والگوس چطور انجام میشه؟');
check('hallux question → approved answer', r.text && r.text.includes('شدت انحراف') && !r.text.includes(PREFIX), `${r.ms} ms`);

// A colleague takes over the chat: assistant silent for a normal question, still says 115 for danger.
const staffId = (await db.query("SELECT id FROM staff WHERE active LIMIT 1")).rows[0].id;
await db.query("UPDATE conversations SET staff_owner = $2, staff_taken_at = now() WHERE external_ref = $1", [conv, staffId]);
const nOut = (await outs()).length;
await post(msg('ساعت کاری کلینیک چطوره؟')); await wait(7000);
check('held chat: normal question → message stored, no assistant reply', (await outs()).length === nOut && (await count("SELECT count(*) n FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.text LIKE 'ساعت کاری کلینیک%'")) === 2);
r = await say('الان درد شدید قفسه سینه دارم و نفسم بالا نمی‌آید');
check('held chat: danger sign → still call 115', r.text && r.text.includes('۱۱۵'), `${r.ms} ms`);
await db.query("UPDATE conversations SET staff_owner = NULL, staff_taken_at = NULL WHERE external_ref = $1", [conv]);
r = await say('آدرس کلینیک کجاست؟');
check('released chat: the assistant answers again', r.text && r.text.includes('ولیعصر'), `${r.ms} ms`);

// cleanup of our fake rows
await db.query(`WITH c AS (SELECT id, patient_id FROM conversations WHERE external_ref = $1),
 e AS (SELECT id FROM events WHERE conversation_id IN (SELECT id FROM c)),
 cb AS (DELETE FROM callbacks WHERE patient_id IN (SELECT patient_id FROM c) RETURNING id),
 r AS (DELETE FROM requests WHERE event_id IN (SELECT id FROM e) RETURNING id),
 m AS (DELETE FROM messages WHERE conversation_id IN (SELECT id FROM c) RETURNING id),
 ev AS (DELETE FROM events WHERE id IN (SELECT id FROM e) RETURNING id),
 cv AS (DELETE FROM conversations WHERE id IN (SELECT id FROM c) RETURNING patient_id)
 DELETE FROM patients WHERE id IN (SELECT patient_id FROM cv) AND instagram_username LIKE 'ig_test_%'`, [conv]);
await db.end();
console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
