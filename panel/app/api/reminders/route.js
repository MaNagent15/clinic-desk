// Called by a timer (n8n, every ~10 minutes): sends due reminders and expires old proposals.
// POST /api/reminders with header x-tools-secret (= PHONE_TOOLS_SECRET). Safe to call twice.
import { timingSafeEqual } from 'crypto';
import { db } from '@/lib/db.js';
import { runReminderJob } from '@/lib/reminders.js';

export const dynamic = 'force-dynamic';

function authorised(req) {
  const want = process.env.PHONE_TOOLS_SECRET || '';
  const got = req.headers.get('x-tools-secret') || '';
  return want.length > 0 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

export async function POST(req) {
  if (!authorised(req)) return Response.json({ error: 'unauthorised' }, { status: 401 });
  try { return Response.json({ ok: true, ...(await runReminderJob(db)) }); }
  catch (e) { console.error('reminder job:', e.message); return Response.json({ ok: false, error: 'job_failed' }, { status: 500 }); }
}
