'use server';
// What a patient can do through the private link: fill the intake form, upload or remove their own files.
// The link is the only key. Nothing here shows anything about other patients.
import { redirect } from 'next/navigation';
import { db } from '@/lib/db.js';
import { INTAKE_FIELDS, DOC_KINDS, MAX_BYTES, MAX_DOCS, sniffType, cleanName } from '@/lib/intake.js';

const HITS = globalThis.__intakeHits || (globalThis.__intakeHits = new Map());
const tooMany = (key, max) => {
  const now = Date.now();
  const recent = (HITS.get(key) || []).filter(t => now - t < 3600e3);
  HITS.set(key, recent.length >= max ? recent : [...recent, now]);
  return recent.length >= max;
};

async function linkFor(token) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token || '')) return null;
  const { rows } = await db.query(
    `SELECT patient_id FROM patient_upload_links WHERE token = $1 AND revoked_at IS NULL AND expires_at > now()`, [token]);
  return rows[0] || null;
}
const back = (token, code) => redirect(`/intake/${token}?msg=${code}`);
const log = (patientId, docId, action) => db.query(
  `INSERT INTO document_log (patient_id, document_id, actor, action) VALUES ($1, $2, 'patient', $3)`, [patientId, docId, action]);

export async function saveIntake(token, formData) {
  const link = await linkFor(token);
  if (!link) back(token, 'invalid');
  if (tooMany('save:' + token, 30)) back(token, 'limited');
  const v = Object.fromEntries(INTAKE_FIELDS.map(([k]) => [k, String(formData.get(k) || '').trim().slice(0, 1500) || null]));
  const noDocs = formData.get('no_documents') === 'on';
  await db.query(
    `INSERT INTO patient_intake (patient_id, chief_complaint, prior_surgeries, medications, allergies, conditions, no_documents, submitted_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), now())
     ON CONFLICT (patient_id) DO UPDATE SET chief_complaint = $2, prior_surgeries = $3, medications = $4, allergies = $5, conditions = $6,
       no_documents = $7, submitted_at = now(), updated_at = now(), reviewed_by = NULL, reviewed_at = NULL`,
    [link.patient_id, v.chief_complaint, v.prior_surgeries, v.medications, v.allergies, v.conditions, noDocs]);
  await log(link.patient_id, null, 'intake_saved');
  back(token, 'saved');
}

export async function uploadDocument(token, formData) {
  const link = await linkFor(token);
  if (!link) back(token, 'invalid');
  if (tooMany('up:' + token, 30)) back(token, 'limited');
  const file = formData.get('file');
  if (!file || typeof file === 'string' || file.size === 0) back(token, 'no_file');
  if (file.size > MAX_BYTES) back(token, 'too_big');
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffType(buf);
  if (!mime) back(token, 'bad_type');
  const { rows: [c] } = await db.query('SELECT count(*) AS n FROM patient_documents WHERE patient_id = $1', [link.patient_id]);
  if (Number(c.n) >= MAX_DOCS) back(token, 'too_many');
  const kind = DOC_KINDS[formData.get('kind')] ? formData.get('kind') : 'other';
  const note = String(formData.get('note') || '').trim().slice(0, 300) || null;
  const { rows: [d] } = await db.query(
    `INSERT INTO patient_documents (patient_id, kind, note, filename, mime, size_bytes, data, uploaded_by) VALUES ($1, $2, $3, $4, $5, $6, $7, 'patient') RETURNING id`,
    [link.patient_id, kind, note, cleanName(file.name, mime), mime, buf.length, buf]);
  await db.query(`UPDATE patient_intake SET no_documents = false WHERE patient_id = $1`, [link.patient_id]);
  await log(link.patient_id, d.id, 'upload');
  back(token, 'uploaded');
}

// A patient may remove a file they sent, until staff have reviewed it.
export async function removeDocument(token, docId) {
  const link = await linkFor(token);
  if (!link) back(token, 'invalid');
  const r = await db.query('DELETE FROM patient_documents WHERE id = $1 AND patient_id = $2 AND reviewed_at IS NULL', [docId, link.patient_id]);
  if (r.rowCount) await log(link.patient_id, docId, 'delete');
  back(token, r.rowCount ? 'removed' : 'cannot_remove');
}
