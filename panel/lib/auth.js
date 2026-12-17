// Panel login: one shared password (PANEL_PASSWORD) and the staff member picks their name.
// The session cookie holds the staff id and an expiry, signed with HMAC so it cannot be changed.
// Every page and server action calls requireStaff(); the phone tools API uses x-tools-secret instead.
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db.js';

const COOKIE = 'clinic_session';
const DAYS = 7;

function key() {
  const pw = process.env.PANEL_PASSWORD;
  if (!pw) throw new Error('PANEL_PASSWORD is not set');
  return createHmac('sha256', 'clinic-desk-panel').update(pw).digest();
}
const sign = value => createHmac('sha256', key()).update(value).digest('base64url');

export function passwordMatches(input) {
  const a = Buffer.from(String(input || ''));
  const b = Buffer.from(process.env.PANEL_PASSWORD || '');
  return a.length === b.length && b.length > 0 && timingSafeEqual(a, b);
}

export async function startSession(staffId) {
  const value = `${staffId}.${Date.now() + DAYS * 864e5}`;
  (await cookies()).set(COOKIE, `${value}.${sign(value)}`, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: DAYS * 86400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentStaff() {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, sig] = raw.split('.');
  if (!id || !exp || !sig) return null;
  const expected = sign(`${id}.${exp}`);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) < Date.now()) return null;
  const { rows } = await db.query('SELECT id, coalesce(name_fa, name) AS name, role FROM staff WHERE id = $1 AND active', [id]);
  return rows[0] || null;
}

export async function requireStaff() {
  const s = await currentStaff();
  if (!s) redirect('/login');
  return s;
}

// Agent settings and similar changes: admin only.
export async function requireAdmin() {
  const s = await requireStaff();
  if (s.role !== 'admin') redirect('/?error=admin_only');
  return s;
}
