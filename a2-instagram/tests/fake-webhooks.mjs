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

check('wrong signature → 401', (await post(msg('CLINIC-TEST سلام'), null, 'deadbeef')) === 401);
check('signed with another secret → 401', (await post(msg('CLINIC-TEST سلام'), 'not-the-secret')) === 401);
check('valid signature → 200', (await post(msg('بدون عبارت تست'))) === 200);
await wait(3000);
check('no test phrase → nothing stored', (await count(inConv)) === 0);
check('other account → nothing stored', (await post(msg('CLINIC-TEST سلام', {}) && { ...msg('CLINIC-TEST سلام'), account: { accountId: 'someone-else' } })) === 200 && (await wait(3000), (await count(inConv)) === 0));
check('outgoing message ignored', (await post(msg('CLINIC-TEST سلام', { direction: 'outgoing' })) === 200) && (await wait(3000), (await count(inConv)) === 0));

const first = msg('CLINIC-TEST سلام، می‌خواهم برای کنترل زانو نوبت بگیرم');
check('test message → 200', (await post(first)) === 200);
await wait(15000);
check('test message stored once, phrase removed', (await count(inConv)) === 1 && (await db.query("SELECT text FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.direction='incoming'", [conv])).rows[0].text.startsWith('سلام'));
check('event and request created by A3', (await count("SELECT count(*) n FROM requests r JOIN events e ON e.id=r.event_id JOIN conversations c ON c.id=e.conversation_id WHERE c.external_ref=$1")) === 1);
await post(first); await wait(4000);
check('same message twice → still one', (await count(inConv)) === 1);

check('danger message → 200', (await post(msg('CLINIC-TEST دو روز پیش عمل کردم و الان درد شدید قفسه سینه دارم و نفسم بالا نمی‌آید'))) === 200);
await wait(15000);
const pr = (await db.query("SELECT r.priority, r.rule_hits FROM requests r JOIN events e ON e.id=r.event_id JOIN conversations c ON c.id=e.conversation_id WHERE c.external_ref=$1 ORDER BY r.created_at DESC LIMIT 1", [conv])).rows[0];
check('danger message → P1', pr && pr.priority === 'P1', JSON.stringify(pr));
const out = (await db.query("SELECT text FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.direction='outgoing' ORDER BY sent_at DESC LIMIT 1", [conv])).rows[0];
check('reply to danger message says call 115', out && out.text.includes('۱۱۵'), out ? '' : '(no reply logged)');

check('hallux question → 200', (await post(msg('CLINIC-TEST عمل هالوکس والگوس چطور انجام میشه؟'))) === 200);
await wait(15000);
const ans = (await db.query("SELECT text FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.external_ref=$1 AND m.direction='outgoing' ORDER BY sent_at DESC LIMIT 1", [conv])).rows[0];
check('hallux question → approved answer with clinic name', ans && ans.text.startsWith('کلینیک ارتوپدی سرو') && ans.text.includes('شدت انحراف'), ans ? '' : '(no reply logged)');

// cleanup of our fake rows
await db.query(`WITH c AS (SELECT id, patient_id FROM conversations WHERE external_ref = $1),
 e AS (SELECT id FROM events WHERE conversation_id IN (SELECT id FROM c)),
 r AS (DELETE FROM requests WHERE event_id IN (SELECT id FROM e) RETURNING id),
 m AS (DELETE FROM messages WHERE conversation_id IN (SELECT id FROM c) RETURNING id),
 ev AS (DELETE FROM events WHERE id IN (SELECT id FROM e) RETURNING id),
 cv AS (DELETE FROM conversations WHERE id IN (SELECT id FROM c) RETURNING patient_id)
 DELETE FROM patients WHERE id IN (SELECT patient_id FROM cv) AND instagram_username LIKE 'ig_test_%'`, [conv]);
await db.end();
console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
