import { db } from '@/lib/db.js';

export const dynamic = 'force-dynamic';

// /api/health        → the app is up (used by Docker and Coolify; does not need the database)
// /api/health?db=1   → also checks the database (for people: shows if DATABASE_URL is right)
export async function GET(req) {
  if (new URL(req.url).searchParams.get('db') !== '1') return Response.json({ ok: true });
  try {
    await Promise.race([db.query('SELECT 1'), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))]);
    return Response.json({ ok: true, database: 'ok' });
  } catch {
    return Response.json({ ok: false, error: 'database' }, { status: 503 });
  }
}
