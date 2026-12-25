// Small helper: start headless Edge and talk to it over the DevTools protocol (no outside packages).
import { spawn } from 'child_process';
import { mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function openEdge(extraArgs = []) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const profile = mkdtempSync(join(tmpdir(), 'clinic-video-'));
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, '--no-first-run', '--hide-scrollbars',
    '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required', `--user-data-dir=${profile}`, ...extraArgs, 'about:blank'], { stdio: 'ignore' });
  let list;
  for (let i = 0; i < 100 && !list; i++) { await wait(300); try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch {} }
  if (!list) throw new Error('Edge did not start');
  const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } });
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async expr => {
    const m = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluate failed');
    return m.result?.result?.value;
  };
  await send('Page.enable'); await send('Network.enable');
  const close = () => { try { ws.close(); } catch {} edge.kill(); };
  return { send, ev, close, wait };
}
