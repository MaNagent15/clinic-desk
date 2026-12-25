// Panel login: one shared password (PANEL_PASSWORD) and the staff member picks their name.
// The session cookie holds the staff id and an expiry, signed with HMAC so it cannot be changed.
// Every page and server action calls requireStaff(); the phone tools API uses x-tools-secret instead.
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { mayOpen } from './access.js';
import { firstAllowed } from './roles.js';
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
  const { rows } = await db.query('SELECT s.id, coalesce(s.name_fa, s.name) AS name, s.role, r.label AS role_label FROM staff s JOIN roles r ON r.key = s.role WHERE s.id = $1 AND s.active', [id]);
  return rows[0] || null;
}

// Every staff page and action starts here. Besides the login it checks the role's access to the page being opened
// (settings on «همکاران و نقش‌ها»). A role without access to «/» is sent to the first page it may open.
export async function requireStaff() {
  const s = await currentStaff();
  if (!s) redirect('/login');
  const path = (await headers()).get('x-pathname');
  if (path) {
    const { ok, allow } = await mayOpen(s.role, path);
    if (!ok) redirect(path === '/' || path.startsWith('/requests') ? (firstAllowed(allow) || '/no-access') : '/no-access');
  }
  return s;
}

// Agent settings and similar changes: admin only.
export async function requireAdmin() {
  const s = await requireStaff();
  if (s.role !== 'admin') redirect('/?error=admin_only');
  return s;
}
