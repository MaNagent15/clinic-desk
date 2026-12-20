'use server';
// Patient actions on the private appointment link. Each needs an explicit press of a button (POST), never a plain page visit.
import { redirect } from 'next/navigation';
import { db } from '@/lib/db.js';
import { patientConfirm, patientCancel, validToken } from '@/lib/appt-links.js';

const HITS = globalThis.__apptHits || (globalThis.__apptHits = new Map());
const tooMany = key => {
  const now = Date.now();
  const recent = (HITS.get(key) || []).filter(t => now - t < 3600e3);
  HITS.set(key, recent.length >= 20 ? recent : [...recent, now]);
  return recent.length >= 20;
};

export async function confirmVisit(token) {
  if (!validToken(token) || tooMany(token)) redirect(`/appt/${token}?msg=limited`);
  redirect(`/appt/${token}?msg=${await patientConfirm(db, token)}`);
}

export async function cancelVisit(token) {
  if (!validToken(token) || tooMany(token)) redirect(`/appt/${token}?msg=limited`);
  const r = await patientCancel(db, token);
  redirect(`/appt/${token}?msg=${r === 'cancelled' ? 'cancelled' : r === 'already' ? 'already_cancelled' : 'unavailable'}`);
}
