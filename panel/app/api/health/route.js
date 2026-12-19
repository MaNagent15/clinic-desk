import { db, databaseUrl } from '@/lib/db.js';

export const dynamic = 'force-dynamic';

// /api/health        → the app is up (used by Docker and Coolify; does not need the database)
// /api/health?db=1   → also checks the database (for people: shows if DATABASE_URL is right)
export async function GET(req) {
  if (new URL(req.url).searchParams.get('db') !== '1') return Response.json({ ok: true });
  try {
    await Promise.race([db.query('SELECT 1'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
    return Response.json({ ok: true, database: 'ok' });
  } catch (e) {
    // Only the error kind, never the address or the password.
    const kind = !databaseUrl() ? 'DATABASE_URL is empty'
      : e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? 'host not found'
      : e.code === 'ECONNREFUSED' ? 'connection refused (wrong host or port)'
      : e.code === '28P01' ? 'wrong user or password'
      : e.code === '3D000' ? 'database name does not exist'
      : e.message === 'timeout' || e.code === 'ETIMEDOUT' ? 'timeout (host or port not reachable)'
      : 'other: ' + (e.code || 'unknown');
    // Where it tried to connect, without user or password: helps find a wrong paste.
    const v = databaseUrl();
    let target = `unreadable (length ${v.length}, starts "${v.slice(0, 11)}", newline ${/[\r\n]/.test(v)}, spaces ${/\s/.test(v)})`;
    try { const u = new URL(databaseUrl()); target = `${u.protocol}//${u.hostname}:${u.port || 5432}${u.pathname}`; } catch {}
    // Which settings reached the container (names only, true/false; never values).
    const env = Object.fromEntries(['DATABASE_URL', 'PANEL_PASSWORD', 'PHONE_TOOLS_SECRET', 'ZERNIO_WEBHOOK_URL', 'ZERNIO_WEBHOOK_SECRET', 'ZERNIO_ACCOUNT_ID'].map(k => [k, !!process.env[k]]));
    return Response.json({ ok: false, error: 'database', kind, target, env }, { status: 503 });
  }
}
