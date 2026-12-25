// Server side of the access settings: read what a role may open, and check a path.
import { db } from './db.js';
import { PAGE_KEYS, DEFAULT_ACCESS, ADMIN_ONLY, pageKey } from './roles.js';

// Admin always has everything. Other roles: the row in role_access, or the default when there is no row yet.
export async function allowedFor(role) {
  if (role === 'admin') return PAGE_KEYS;
  const { rows } = await db.query('SELECT page, allowed FROM role_access WHERE role = $1', [role]);
  const set = new Map(rows.map(r => [r.page, r.allowed]));
  return PAGE_KEYS.filter(k => !ADMIN_ONLY.includes(k) && (set.has(k) ? set.get(k) : (DEFAULT_ACCESS[role] || []).includes(k)));
}

export async function mayOpen(role, path) {
  const key = pageKey(path);
  if (!key) return { ok: true, allow: null };
  const allow = await allowedFor(role);
  return { ok: allow.includes(key), allow };
}
