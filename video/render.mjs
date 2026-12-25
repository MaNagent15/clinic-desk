// Render intro.html to a video with headless Edge only (no outside packages).
//   node video/render.mjs stills 1.5 6 12 ...   → PNG stills at those seconds (out/stills/), to check layout
//   node video/render.mjs video                 → frames (out/frames/) and then out/intro-fa-16x9.webm
// How: a small local web server serves this folder; Edge draws each frame with window.seek(t) and
// takes a screenshot; then encoder.html plays the frames into a canvas and records it (MediaRecorder, VP9).
import { createServer } from 'http';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync, statSync } from 'fs';
import { extname, join, normalize } from 'path';
import { openEdge } from './cdp.mjs';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const OUT = join(DIR, 'out');
const FPS = 30;
const [mode = 'stills', ...rest] = process.argv.slice(2);
const page = process.env.PAGE || 'intro.html';
const W = Number(process.env.W || 1920), H = Number(process.env.H || 1080);
const name = process.env.NAME || 'intro-fa-16x9';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.webm': 'video/webm' };
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/upload') {
    const chunks = []; req.on('data', c => chunks.push(c));
    req.on('end', () => { mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, url.searchParams.get('name')), Buffer.concat(chunks)); res.end('ok'); });
    return;
  }
  const file = normalize(join(DIR, decodeURIComponent(url.pathname)));
  if (!file.startsWith(normalize(DIR)) || !existsSync(file) || statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const { send, ev, close, wait } = await openEdge();
try {
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `${BASE}/${page}` }); await wait(1500);
  await ev('window.ready.then(() => true)');
  const duration = await ev('window.DURATION');

  if (mode === 'stills') {
    mkdirSync(join(OUT, 'stills'), { recursive: true });
    for (const t of rest.map(Number)) {
      await ev(`window.seek(${t})`);
      const s = await send('Page.captureScreenshot', { format: 'png' });
      const f = join(OUT, 'stills', `${String(t).replace('.', '_')}.png`);
      writeFileSync(f, Buffer.from(s.result.data, 'base64')); console.log('still', t, '→', f);
    }
  } else {
    const frames = join(OUT, 'frames');
    const n = Math.round(duration * FPS); const t0 = Date.now();
    if (mode === 'video') {                                   // 'encode' reuses the frames already on disk
      rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
      for (let f = 0; f < n; f++) {
        await ev(`window.seek(${(f / FPS).toFixed(4)})`);
        const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 94 });
        writeFileSync(join(frames, `${String(f).padStart(5, '0')}.jpg`), Buffer.from(s.result.data, 'base64'));
        if (f % 150 === 0) console.log(`frame ${f}/${n} (${Math.round((Date.now() - t0) / 1000)} s)`);
      }
    }
    console.log('encoding (exact timestamps)…');
    await send('Page.navigate', { url: `${BASE}/encoder.html?n=${n}&fps=${FPS}&w=${W}&h=${H}&name=${name}.webm` }); await wait(1000);
    const r = await ev('window.done');
    console.log('encoder:', JSON.stringify(r));
  }
} catch (e) { console.error("ERROR", e.message); process.exitCode = 1; } finally { close(); server.close(); setTimeout(() => process.exit(), 200); }
