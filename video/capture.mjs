// Screenshots of the real panel (fictional demo data) for the intro video.
// Usage: node video/capture.mjs [base-url]   (default http://localhost:3100; reads PANEL_PASSWORD and DATABASE_URL from .env, prints neither)
// The real doctor name is swapped on screen only (DOM), never in the database.
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { createHmac } from 'crypto';
import { createRequire } from 'module';
import { openEdge } from './cdp.mjs';

const require = createRequire(import.meta.url);
const pg = require('../panel/node_modules/pg');
const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const OUT = ROOT + 'video/assets/shots';
mkdirSync(OUT, { recursive: true });
const BASE = process.argv[2] || 'http://localhost:3100';
const env = Object.fromEntries(readFileSync(ROOT + '.env', 'utf8').split(/\r?\n/).filter(l => /^[A-Z0-9_]+=/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

const c = new pg.Client({ connectionString: env.DATABASE_URL }); c.on('error', () => {});
await c.connect();
const staff = (await c.query("SELECT id FROM staff WHERE active AND role = 'admin' ORDER BY name LIMIT 1")).rows[0];
await c.end();
const key = createHmac('sha256', 'clinic-desk-panel').update(env.PANEL_PASSWORD).digest();
const v = `${staff.id}.${Date.now() + 3600e3}`;
const cookie = `${v}.${createHmac('sha256', key).update(v).digest('base64url')}`;

// Names that must never appear in the video, and what to show instead.
const SWAP = [['دکتر ا. مهرور', 'دکتر ف. نیکو'], ['Dr. A. Mehrvar', 'Dr. F. Niku'], ['مهرور', 'نیکو']];
const scrub = `(() => { const sw = ${JSON.stringify(SWAP)}; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { for (const [a, b] of sw) if (n.nodeValue.includes(a)) n.nodeValue = n.nodeValue.split(a).join(b); } document.querySelectorAll('[title],[aria-label]').forEach(e => { for (const at of ['title','aria-label']) { const x = e.getAttribute(at); if (x) for (const [a,b] of sw) if (x.includes(a)) e.setAttribute(at, x.split(a).join(b)); } }); return document.body.innerText.includes('مهرور') || document.body.innerText.includes('Mehrvar'); })()`;

// Only the inbox is used as a real screenshot (shot 3). The other shots are drawn in intro.html with
// fictional rows, because the live demo data is thin and some pages show phone numbers.
const PAGES = [
  ['inbox', '/'],
];

const { send, ev, close, wait } = await openEdge();
try {
  const domain = new URL(BASE).hostname;
  await send('Network.setCookie', { name: 'clinic_session', value: cookie, domain, path: '/', httpOnly: true, secure: BASE.startsWith('https') });
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });
  for (const [name, path] of PAGES) {
    await send('Page.navigate', { url: BASE + path }); await wait(5000);
    await ev(`document.querySelectorAll('.side-mark,.page-mark').forEach(e => e.remove()); 1`);
    const left = await ev(scrub);
    const s = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${OUT}/${name}.png`, Buffer.from(s.result.data, 'base64'));
    console.log(name.padEnd(10), left ? 'REAL NAME STILL VISIBLE' : 'ok');
  }
} catch (e) { console.error("ERROR", e.message); process.exitCode = 1; } finally { close(); setTimeout(() => process.exit(), 200); }
