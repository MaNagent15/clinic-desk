import { db } from '@/lib/db.js';
import { currentStaff } from '@/lib/auth.js';

export const dynamic = 'force-dynamic';

// A patient's file, only for a logged-in staff member. Every view is logged.
export async function GET(_req, { params }) {
  const me = await currentStaff();
  if (!me) return new Response('login required', { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('not found', { status: 404 });
  const { rows: [d] } = await db.query('SELECT patient_id, filename, mime, data FROM patient_documents WHERE id = $1', [id]);
  if (!d) return new Response('not found', { status: 404 });
  await db.query(`INSERT INTO document_log (patient_id, document_id, actor, staff_id, action) VALUES ($1, $2, 'staff', $3, 'view')`, [d.patient_id, id, me.id]);
  return new Response(d.data, { headers: {
    'content-type': d.mime,
    'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(d.filename)}`,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    'cache-control': 'private, no-store',
  } });
}
