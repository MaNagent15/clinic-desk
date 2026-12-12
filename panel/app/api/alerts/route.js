// Polled by the panel every 20 seconds (app/Live.js): open P1/P2 counts and the newest one. Staff session only.
import { db } from '@/lib/db.js';
import { currentStaff } from '@/lib/auth.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await currentStaff())) return Response.json({ error: 'unauthorised' }, { status: 401 });
  const [{ rows: [c] }, { rows: [latest] }] = await Promise.all([
    db.query(`SELECT count(*) FILTER (WHERE priority = 'P1') AS p1, count(*) FILTER (WHERE priority = 'P2') AS p2,
                     count(*) FILTER (WHERE overdue) AS overdue FROM queue`),
    db.query(`SELECT id, priority, summary, created_at FROM queue WHERE priority IN ('P1', 'P2') ORDER BY created_at DESC LIMIT 1`),
  ]);
  return Response.json({
    p1: Number(c.p1), p2: Number(c.p2), overdue: Number(c.overdue),
    latest: latest ? { id: latest.id, priority: latest.priority, summary: latest.summary } : null,
  });
}
