// Check a rendered video: duration, size, and still frames taken from the video itself.
// Usage: node video/check.mjs out/intro-fa-16x9.webm 5.6 30.8 59
import { createServer } from 'http';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, normalize, extname } from 'path';
import { openEdge } from './cdp.mjs';

const DIR = new URL('.', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const [file, ...times] = process.argv.slice(2);
const server = createServer((req, res) => {
  const p = normalize(join(DIR, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(`<body style="margin:0;background:#000"><video id="v" muted playsinline style="width:1920px;height:1080px" src="/${file}"></video></body>`); }
  if (!p.startsWith(normalize(DIR)) || !existsSync(p)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', extname(p) === '.webm' ? 'video/webm' : 'application/octet-stream');
  const buf = readFileSync(p); res.setHeader('accept-ranges', 'bytes');
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (!m) return res.end(buf);
  const a = m[1] ? +m[1] : 0, b = m[2] ? +m[2] : buf.length - 1;          // range requests, like a real web server (needed for seeking)
  res.statusCode = 206; res.setHeader('content-range', `bytes ${a}-${b}/${buf.length}`); res.end(buf.subarray(a, b + 1));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { send, ev: ev0, close, wait } = await openEdge();
const ev = x => ev0(`Promise.race([(${x}), new Promise(r => setTimeout(() => r('TIMEOUT'), 15000))])`);
try {
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` }); await wait(1500);
  const meta = await ev(`new Promise(r => { const v = document.getElementById('v'); const go = () => r({ duration: v.duration, w: v.videoWidth, h: v.videoHeight, seekable: v.seekable.length ? v.seekable.end(0) : 0 }); v.readyState >= 1 ? go() : v.onloadedmetadata = go; v.onerror = () => r({ error: v.error && v.error.message }); })`);
  console.log('meta', JSON.stringify(meta));
  // play 4 seconds and count frames actually shown
  const play = await ev(`new Promise(r => { const v = document.getElementById('v'); v.currentTime = 20; let n = 0; const cb = () => { n++; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); v.onseeked = () => { v.onseeked = null; v.play(); setTimeout(() => { v.pause(); const q = v.getVideoPlaybackQuality(); r({ shown: n, total: q.totalVideoFrames, dropped: q.droppedVideoFrames, at: v.currentTime }); }, 4000); }; })`);
  console.log('play 4 s from 20 s', JSON.stringify(play));
  mkdirSync(join(DIR, 'out', 'check'), { recursive: true });
  for (const t of times) {
    await ev(`new Promise(r => { const v = document.getElementById('v'); v.onseeked = () => requestAnimationFrame(() => requestAnimationFrame(r)); v.currentTime = ${t}; })`);
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 });
    const f = join(DIR, 'out', 'check', `${String(t).replace('.', '_')}.jpg`);
    writeFileSync(f, Buffer.from(s.result.data, 'base64')); console.log('frame', t, '→', f);
  }
} catch (e) { console.error('ERROR', e.message); } finally { close(); server.close(); setTimeout(() => process.exit(), 200); }
