// Creates the Instagram comment-to-DM automations in Zernio, PAUSED (isActive:false). Staff switch them on in Zernio when a test post is chosen.
// Usage: node a2-instagram/workflow/comment-automations.mjs   (needs ZERNIO_API_KEY and ZERNIO_ACCOUNT_ID in .env; prints no secrets)
import { readFileSync } from 'fs';
const env = Object.fromEntries(readFileSync(new URL('../../.env', import.meta.url), 'utf8').split(/\r?\n/)
  .filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const H = { Authorization: 'Bearer ' + env.ZERNIO_API_KEY, 'content-type': 'application/json' };
const answers = Object.fromEntries(JSON.parse(readFileSync(new URL('../answers.json', import.meta.url), 'utf8')).answers.map(a => [a.id, a.text]));
const PREFIX = 'کلینیک ارتوپدی سرو:\n';
const FOLLOW = 'اگر هنوز صفحه‌ی ما را دنبال نمی‌کنید، لطفاً فالو کنید تا اطلاعات بعدی را از دست ندهید. 🙏';
const PUBLIC_REPLY = 'لطفاً دایرکت خودتون رو چک بفرمایید. اگر هنوز صفحه را دنبال نمی‌کنید، لطفاً فالو کنید 🙏';
const BOOK = 'برای ثبت درخواست نوبت، همین‌جا بنویسید: CLINIC-TEST نوبت';

const list = [
  { name: 'clinic · comment · hallux', keywords: ['هالوکس', 'والگوس', 'بونیون', 'hallux'],
    dm: `${PREFIX}${answers.what_is}\n\n${answers.who}\n\n${BOOK}\n\n${FOLLOW}` },
  { name: 'clinic · comment · booking', keywords: ['نوبت'],
    dm: `${PREFIX}برای گرفتن نوبت، همین‌جا بنویسید: CLINIC-TEST نوبت\nبعد نام، تاریخ تولد و شماره‌ی تماس شما را می‌پرسیم و همکاران پذیرش با شما تماس می‌گیرند.\n\n${FOLLOW}` },
  { name: 'clinic · comment · address and hours', keywords: ['آدرس', 'ساعت کاری'],
    dm: `${PREFIX}${answers.address}\n\n${answers.hours}\n\n${FOLLOW}` },
];

const acc = await (await fetch('https://api.zernio.com/v2/accounts', { headers: H })).json();
const a = (acc.accounts || acc.data || []).find(x => (x._id || x.id || x.accountId) === env.ZERNIO_ACCOUNT_ID);
const profileId = a && (typeof a.profileId === 'object' ? a.profileId._id : a.profileId);
if (!profileId) { console.log('profileId not found in account list; keys:', a ? Object.keys(a).join(',') : 'no account'); process.exit(1); }
const base = 'https://zernio.com/api/v1/comment-automations';
const have = await (await fetch(base + '?accountId=' + env.ZERNIO_ACCOUNT_ID, { headers: H })).json();
const names = new Set((have.automations || have.data || []).map(x => x.name));
for (const x of list) {
  if (names.has(x.name)) { console.log('exists, left as is:', x.name); continue; }
  const body = { profileId, accountId: env.ZERNIO_ACCOUNT_ID, name: x.name, trigger: 'comment', keywords: x.keywords, matchMode: 'contains',
    dmMessage: x.dm, commentReply: PUBLIC_REPLY, publicReplyPolicy: 'after_dm', isActive: false };
  const r = await fetch(base, { method: 'POST', headers: H, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  console.log(r.status, x.name, j.success ? 'created (paused) id=' + (j.automation && j.automation.id) : JSON.stringify(j).slice(0, 300), j.warnings ? 'warnings: ' + JSON.stringify(j.warnings).slice(0, 200) : '');
}
