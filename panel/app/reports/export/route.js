// Download of the visit report as a CSV file (Excel opens it). Same access as the reports page.
import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { visitRows, visitsCsv, rangeOf } from '@/lib/visit-report.js';
import { APPT_TYPE_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

export async function GET(req) {
  await requireStaff();
  const days = rangeOf(new URL(req.url).searchParams.get('r'));
  const csv = visitsCsv(await visitRows(db, days), APPT_TYPE_LABEL);
  return new Response(csv, { headers: {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="visits-last-${days}-days.csv"`,
    'cache-control': 'no-store',
  } });
}
