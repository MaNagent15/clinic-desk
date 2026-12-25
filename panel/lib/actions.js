'use server';
// Server actions for the panel forms. Each one checks the session and logs to staff_actions.
import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from './db.js';
import { passwordMatches, startSession, endSession, requireStaff, requireAdmin } from './auth.js';
import { bookSlot, confirmAppointment, cancelAppointment, closeAppointment, createCallback, reschedule, callbackNoAnswer } from './scheduler.js';
import { retrySms } from './sms.js';
import { PAGES, ADMIN_ONLY } from './roles.js';

const log = (staffId, action, table, id, note = null) => db.query(
  'INSERT INTO staff_actions (staff_id, action, target_table, target_id, note) VALUES ($1, $2, $3, $4, $5)',
  [staffId, action, table, id, note]);

// Wrong passwords: 5 tries per 15 minutes per address (kept in memory; enough for one server).
const FAILS = globalThis.__loginFails || (globalThis.__loginFails = new Map());
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

export async function login(_prev, formData) {
  const h = await headers();
  const who = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  const now = Date.now();
  const recent = (FAILS.get(who) || []).filter(t => now - t < WINDOW_MS);
  if (recent.length >= MAX_FAILS) return { error: 'تلاش‌های ناموفق زیاد بود. ۱۵ دقیقه بعد دوباره امتحان کنید.' };
  if (!passwordMatches(formData.get('password'))) {
    FAILS.set(who, [...recent, now]);
    return { error: 'رمز درست نیست.' };
  }
  FAILS.delete(who);
  const staffId = formData.get('staff_id');
  const { rows } = await db.query('SELECT id FROM staff WHERE id = $1 AND active', [staffId]);
  if (!rows[0]) return { error: 'نام خود را انتخاب کنید.' };
  await startSession(rows[0].id);
  redirect('/');
}

export async function logout() {
  await endSession();
  redirect('/login');
}

// Taking a request that a colleague already has needs force=1 (the page asks first).
export async function takeRequest(requestId, formData) {
  const me = await requireStaff();
  const { rows } = await db.query('SELECT assigned_to FROM requests WHERE id = $1', [requestId]);
  if (rows[0] && rows[0].assigned_to && rows[0].assigned_to !== me.id && formData?.get('force') !== '1') {
    redirect(`/requests/${requestId}?error=taken_by_other`);
  }
  await db.query(`UPDATE requests SET assigned_to = $2, status = CASE WHEN status = 'new' THEN 'in_progress' ELSE status END WHERE id = $1`, [requestId, me.id]);
  await log(me.id, 'take_request', 'requests', requestId);
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`);
}

export async function setRequestStatus(requestId, formData) {
  const me = await requireStaff();
  const status = formData.get('status');
  if (!['new', 'in_progress', 'waiting_patient', 'waitlist', 'done'].includes(status)) return;
  await db.query(`UPDATE requests SET status = $2, done_at = CASE WHEN $2 = 'done' THEN now() ELSE NULL END WHERE id = $1`, [requestId, status]);
  await log(me.id, 'set_status', 'requests', requestId, status);
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`);
}

// Staff may change a priority only with a reason; the first (A3) priority is kept (docs/priority-rules.md).
export async function changePriority(requestId, _prev, formData) {
  const me = await requireStaff();
  const priority = formData.get('priority');
  const reason = String(formData.get('reason') || '').trim();
  if (!['P1', 'P2', 'P3', 'P4'].includes(priority)) return { error: 'اولویت را انتخاب کنید.' };
  if (reason.length < 5) return { error: 'دلیل تغییر را بنویسید.' };
  const { rows } = await db.query(
    `UPDATE requests SET original_priority = coalesce(original_priority, priority), priority = $2,
       priority_changed_by = $3, priority_change_reason = $4, priority_changed_at = now()
     WHERE id = $1 AND priority <> $2 RETURNING original_priority`, [requestId, priority, me.id, reason]);
  if (!rows[0]) return { error: 'اولویت همان است.' };
  await log(me.id, 'change_priority', 'requests', requestId, `${rows[0].original_priority} → ${priority}: ${reason}`);
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`);
  return { ok: true };
}

export async function bookForRequest(requestId, patientId, appointmentType, slotId) {
  const me = await requireStaff();
  const r = await bookSlot(db, { slotId, patientId, appointmentType, requestId, createdBy: 'staff', staffId: me.id });
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`); revalidatePath('/calendar');
  if (!r.ok) redirect(`/requests/${requestId}?error=${r.error}`);
}

export async function callbackForRequest(requestId) {
  const me = await requireStaff();
  const { rows } = await db.query(
    `SELECT r.priority, r.summary, r.patient_id, p.phone FROM requests r LEFT JOIN patients p ON p.id = r.patient_id WHERE r.id = $1`, [requestId]);
  const r = rows[0];
  if (!r || !r.phone) redirect(`/requests/${requestId}?error=no_phone`);
  await createCallback(db, { phone: r.phone, reason: r.summary || 'تماس با بیمار', priority: r.priority, requestId, patientId: r.patient_id });
  await log(me.id, 'create_callback', 'requests', requestId);
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`);
}

export async function doneCallback(callbackId, formData) {
  const me = await requireStaff();
  if (formData.get('status') === 'no_answer') {
    await callbackNoAnswer(db, { callbackId, staffId: me.id });   // tries again later; after 3 tries the request is marked unreachable
  } else {
    const { rows } = await db.query(
      `UPDATE callbacks SET status = 'done', done_by = $2, done_at = now() WHERE id = $1 AND status = 'open' RETURNING id`, [callbackId, me.id]);
    if (rows[0]) await log(me.id, 'callback_done', 'callbacks', callbackId);
  }
  revalidatePath('/'); revalidatePath('/callbacks'); revalidatePath('/calls');
}

export async function confirmAppt(appointmentId, back) {
  const me = await requireStaff();
  await confirmAppointment(db, { appointmentId, staffId: me.id });
  revalidatePath(back || '/calendar'); revalidatePath('/');
}

// After the visit time: mark a confirmed appointment as done or as a no-show.
export async function closeAppt(appointmentId, outcome, back) {
  const me = await requireStaff();
  await closeAppointment(db, { appointmentId, outcome, staffId: me.id });
  revalidatePath(back || '/calendar'); revalidatePath('/');
}

// Try a failed text message again (up to 5 tries in all).
export async function retrySmsAction(smsId) {
  const me = await requireStaff();
  const r = await retrySms(db, smsId);
  await log(me.id, 'sms_retry', 'sms_log', smsId, r.ok ? 'sent' : (r.error || 'failed'));
  revalidatePath('/sms');
}

// Cancelling needs a reason (kept in staff_actions).
export async function cancelAppt(appointmentId, back, formData) {
  const me = await requireStaff();
  const page = back || '/calendar';
  const reason = String(formData?.get('reason') || '').trim();
  if (reason.length < 3) redirect(page + (page.includes('?') ? '&' : '?') + 'error=cancel_reason');
  await cancelAppointment(db, { appointmentId, staffId: me.id, note: reason });
  revalidatePath(page); revalidatePath('/');
}

// Staff move a patient's appointment to another time, from the request page.
export async function rescheduleForRequest(requestId, appointmentId, slotId) {
  const me = await requireStaff();
  const r = await reschedule(db, { appointmentId, newSlotId: slotId, requestId, createdBy: 'staff', staffId: me.id });
  revalidatePath('/'); revalidatePath(`/requests/${requestId}`); revalidatePath('/calendar');
  if (!r.ok) redirect(`/requests/${requestId}?error=${r.error}`);
}

export async function setAgent(agent, formData) {
  const me = await requireAdmin();
  const enabled = formData.get('enabled') === 'on';
  await db.query('UPDATE agent_settings SET enabled = $2 WHERE agent = $1', [agent, enabled]);
  await log(me.id, enabled ? 'agent_on' : 'agent_off', 'agent_settings', null, agent);
  revalidatePath('/agents');
}

export async function setAutoConfirm(formData) {
  const me = await requireAdmin();
  const on = formData.get('auto_confirm_p4') === 'on';
  await db.query(`UPDATE agent_settings SET options = jsonb_set(options, '{auto_confirm_p4}', to_jsonb($1::boolean)) WHERE agent = 'a4'`, [on]);
  await log(me.id, 'auto_confirm_p4_' + (on ? 'on' : 'off'), 'agent_settings', null, 'a4');
  revalidatePath('/agents');
}

export async function setReminders(formData) {
  const me = await requireAdmin();
  const on = formData.get('reminders') === 'on';
  const hours = [12, 24, 48].includes(Number(formData.get('hours'))) ? Number(formData.get('hours')) : 24;
  const second = [2, 4, 6].includes(Number(formData.get('second'))) ? Number(formData.get('second')) : 4;
  const call = [2, 3, 4].includes(Number(formData.get('call'))) ? Number(formData.get('call')) : 3;
  await db.query(`UPDATE agent_settings SET options = options || jsonb_build_object('reminders', $1::boolean, 'reminder_hours', $2::int, 'reminder_second_h', $3::int, 'reminder_call_h', $4::int) WHERE agent = 'a4'`, [on, hours, second, call]);
  await log(me.id, 'reminders_' + (on ? 'on' : 'off'), 'agent_settings', null, `a4 ${hours}h, second ${second}h, call ${call}h`);
  revalidatePath('/agents');
}

// ---- Staff names and roles (admin only) ----
const roleExists = async key => (await db.query('SELECT 1 FROM roles WHERE key = $1', [key])).rowCount > 0;

export async function addStaff(formData) {
  const me = await requireAdmin();
  const name = String(formData.get('name') || '').trim().slice(0, 60);
  const role = String(formData.get('role') || '');
  if (!name || !(await roleExists(role))) redirect('/staff?msg=bad');
  const { rows } = await db.query(
    `INSERT INTO staff (name, name_fa, role, login_pick) VALUES ($1, $1, $2, $3) RETURNING id`, [name, role, formData.get('login_pick') === 'on']);
  await log(me.id, 'staff_add', 'staff', rows[0].id, role);
  revalidatePath('/staff');
  redirect('/staff?msg=added');
}

export async function setStaffLogin(staffId, formData) {
  const me = await requireAdmin();
  const on = formData.get('on') === '1';
  // an admin who hides every admin from the login list would lock the team out of the list; keep at least one admin visible
  if (!on) {
    const { rows } = await db.query(`SELECT count(*)::int AS n FROM staff WHERE active AND login_pick AND role = 'admin' AND id <> $1`, [staffId]);
    const { rows: [t] } = await db.query(`SELECT role FROM staff WHERE id = $1`, [staffId]);
    if (t?.role === 'admin' && rows[0].n === 0) redirect('/staff?msg=last_admin');
  }
  await db.query(`UPDATE staff SET login_pick = $2 WHERE id = $1 AND active`, [staffId, on]);
  await log(me.id, on ? 'staff_login_on' : 'staff_login_off', 'staff', staffId);
  revalidatePath('/staff');
}

// A person who leaves: the record stays (history keeps their name) but they can no longer log in.
export async function removeStaff(staffId) {
  const me = await requireAdmin();
  if (staffId === me.id) redirect('/staff?msg=self');
  const { rows: [t] } = await db.query('SELECT role FROM staff WHERE id = $1 AND active', [staffId]);
  if (!t) redirect('/staff');
  if (t.role === 'admin') {
    const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM staff WHERE active AND role = 'admin' AND id <> $1`, [staffId]);
    if (c.n === 0) redirect('/staff?msg=last_admin');
  }
  await db.query('UPDATE staff SET active = false, login_pick = false WHERE id = $1', [staffId]);
  await log(me.id, 'staff_remove', 'staff', staffId, t.role);
  revalidatePath('/staff');
  redirect('/staff?msg=removed');
}

export async function setStaffRole(staffId, formData) {
  const me = await requireAdmin();
  const role = String(formData.get('role') || '');
  if (!(await roleExists(role))) redirect('/staff?msg=bad');
  const { rows: [t] } = await db.query('SELECT role FROM staff WHERE id = $1 AND active', [staffId]);
  if (!t) redirect('/staff');
  if (t.role === 'admin' && role !== 'admin') {
    const { rows: [c] } = await db.query(`SELECT count(*)::int AS n FROM staff WHERE active AND role = 'admin' AND id <> $1`, [staffId]);
    if (c.n === 0) redirect('/staff?msg=last_admin');
  }
  // the role CHECK on `staff` also gates provider roles used by slots; changing a doctor's role does not move their slots
  await db.query('UPDATE staff SET role = $2 WHERE id = $1', [staffId, role]);
  await log(me.id, 'staff_role', 'staff', staffId, `${t.role}>${role}`);
  revalidatePath('/staff');
  redirect('/staff?msg=saved');
}

// Roles made in the panel (the four built-in ones stay). A new role starts with no pages; tick them in the access table.
export async function addRole(formData) {
  const me = await requireAdmin();
  const label = String(formData.get('label') || '').trim().slice(0, 40);
  if (!label) redirect('/staff?msg=bad');
  const { rows: dup } = await db.query('SELECT 1 FROM roles WHERE label = $1', [label]);
  if (dup[0]) redirect('/staff?msg=role_exists');
  const key = 'r_' + randomBytes(4).toString('hex');
  await db.query('INSERT INTO roles (key, label) VALUES ($1, $2)', [key, label]);
  await log(me.id, 'role_add', 'roles', null, label);
  revalidatePath('/staff');
  redirect('/staff?msg=role_added');
}

export async function removeRole(key) {
  const me = await requireAdmin();
  const { rows: [r] } = await db.query('SELECT builtin FROM roles WHERE key = $1', [key]);
  if (!r) redirect('/staff');
  if (r.builtin) redirect('/staff?msg=role_builtin');
  const { rows: [u] } = await db.query('SELECT count(*)::int AS n FROM staff WHERE role = $1', [key]);
  if (u.n > 0) redirect('/staff?msg=role_in_use');
  await db.query('DELETE FROM roles WHERE key = $1', [key]);
  await log(me.id, 'role_remove', 'roles', null, key);
  revalidatePath('/staff');
  redirect('/staff?msg=role_removed');
}

// The access table: one checkbox per role and page. Admin is not in the table (always everything).
export async function saveAccess(formData) {
  const me = await requireAdmin();
  const rows = [];
  const { rows: roleRows } = await db.query(`SELECT key FROM roles WHERE key <> 'admin'`);
  for (const { key: role } of roleRows) {
    for (const [page] of PAGES) rows.push([role, page, !ADMIN_ONLY.includes(page) && formData.get(`${role}|${page}`) === 'on']);
  }
  // one statement, not 33: the database is far away and each round trip costs time
  await db.query(`INSERT INTO role_access (role, page, allowed) SELECT * FROM unnest($1::text[], $2::text[], $3::boolean[])
                  ON CONFLICT (role, page) DO UPDATE SET allowed = EXCLUDED.allowed`, [rows.map(r => r[0]), rows.map(r => r[1]), rows.map(r => r[2])]);
  await log(me.id, 'access_saved', 'role_access', null);
  revalidatePath('/', 'layout');
  redirect('/staff?msg=saved');
}

// ---- Instagram Direct: staff take over a chat and answer from the panel ----
const WINDOW_H = 24;                 // Instagram allows a reply for 24 hours after the patient's last message

export async function takeChat(conversationId, formData) {
  const me = await requireStaff();
  const { rows } = await db.query('SELECT staff_owner FROM conversations WHERE id = $1', [conversationId]);
  if (!rows[0]) return;
  if (rows[0].staff_owner && rows[0].staff_owner !== me.id && formData?.get('force') !== '1') redirect(`/chats?id=${conversationId}&msg=taken_by_other`);
  await db.query('UPDATE conversations SET staff_owner = $2, staff_taken_at = now() WHERE id = $1', [conversationId, me.id]);
  await log(me.id, 'take_chat', 'conversations', conversationId);
  revalidatePath('/chats');
}

export async function releaseChat(conversationId) {
  const me = await requireStaff();
  await db.query('UPDATE conversations SET staff_owner = NULL, staff_taken_at = NULL WHERE id = $1', [conversationId]);
  await log(me.id, 'release_chat', 'conversations', conversationId);
  revalidatePath('/chats');
}

export async function sendChatMessage(conversationId, formData) {
  const me = await requireStaff();
  const text = String(formData.get('text') || '').trim().slice(0, 1000);
  const back = code => redirect(`/chats?id=${conversationId}&msg=${code}`);
  if (!text) back('empty');
  const { rows } = await db.query(
    `SELECT channel, external_ref, staff_owner, last_patient_message_at,
            last_patient_message_at > now() - make_interval(hours => $2) AS in_window
     FROM conversations WHERE id = $1`, [conversationId, WINDOW_H]);
  const c = rows[0];
  if (!c || c.channel !== 'instagram') back('not_instagram');
  if (c.staff_owner !== me.id) back('not_mine');
  if (!c.in_window) back('window');
  let externalId = null, demo = false;
  if (/^(demo|sim)-/.test(c.external_ref || '')) demo = true;  // sample or simulator chat: nothing real to send to
  else {
    const key = process.env.ZERNIO_API_KEY, account = process.env.ZERNIO_ACCOUNT_ID;
    if (!key || !account) back('no_key');
    let ok = false;
    try {
      const r = await fetch(`https://zernio.com/api/v1/inbox/conversations/${encodeURIComponent(c.external_ref)}/messages`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ accountId: account, message: text }), signal: AbortSignal.timeout(15000),
      });
      ok = r.ok;
      if (ok) { const j = await r.json().catch(() => ({})); externalId = (j.data && j.data.messageId) || null; }
    } catch { ok = false; }
    if (!ok) back('send_failed');
  }
  await db.query(
    `INSERT INTO messages (conversation_id, direction, sender, text, external_id) VALUES ($1, 'outgoing', 'staff', $2, $3)`,
    [conversationId, text, externalId]);
  await log(me.id, 'chat_reply', 'conversations', conversationId, demo ? 'demo chat, not sent' : null);
  revalidatePath('/chats');
  back(demo ? 'sent_demo' : 'sent');
}

// ---- An Instagram sender we know only by a pseudonym: staff add the phone (and name) they learned ----
const toLatinDigits = s => String(s || '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function cleanPhone(raw) {
  const d = toLatinDigits(raw).replace(/[\s\-()]/g, '');
  if (/^09\d{9}$/.test(d)) return '+98' + d.slice(1);
  if (/^\+98 ?9\d{9}$/.test(d) || /^\+989\d{9}$/.test(d)) return d.replace(' ', '');
  if (/^00989\d{9}$/.test(d)) return '+' + d.slice(2);
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  return null;
}

// If another patient record already has this phone, this one is merged into it (chats, requests, appointments move over).
export async function linkPatient(requestId, formData) {
  const me = await requireStaff();
  const bail = code => redirect(`/requests/${requestId}?error=${code}`);
  const phone = cleanPhone(formData.get('phone'));
  if (!phone) bail('bad_phone');
  const first = String(formData.get('first_name') || '').trim().slice(0, 60) || null;
  const last = String(formData.get('last_name') || '').trim().slice(0, 60) || null;
  let ok = true;
  try {
    await db.tx(async t => {
      const { rows: [rq] } = await t.query('SELECT patient_id FROM requests WHERE id = $1', [requestId]);
      if (!rq || !rq.patient_id) throw new Error('no patient');
      const { rows: [other] } = await t.query('SELECT id FROM patients WHERE phone = $1', [phone]);
      if (other && other.id !== rq.patient_id) {
        const { rows: tables } = await t.query(`SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
          WHERE c.table_schema = 'public' AND c.column_name = 'patient_id'`);
        const { rows: [src] } = await t.query('SELECT instagram_username, first_name, last_name FROM patients WHERE id = $1', [rq.patient_id]);
        await t.query('UPDATE patients SET instagram_username = NULL WHERE id = $1', [rq.patient_id]);
        await t.query('UPDATE patient_intake SET patient_id = $1 WHERE patient_id = $2 AND NOT EXISTS (SELECT 1 FROM patient_intake WHERE patient_id = $1)', [other.id, rq.patient_id]);
        for (const { table_name } of tables.filter(x => x.table_name !== 'patient_intake')) await t.query(`UPDATE "${table_name}" SET patient_id = $1 WHERE patient_id = $2`, [other.id, rq.patient_id]);
        await t.query(`UPDATE patients SET instagram_username = coalesce(instagram_username, $2), first_name = coalesce(first_name, $3, $5), last_name = coalesce(last_name, $4, $6) WHERE id = $1`,
          [other.id, src.instagram_username, src.first_name, src.last_name, first, last]);
        await t.query('DELETE FROM patients WHERE id = $1', [rq.patient_id]);
        await t.query(`INSERT INTO staff_actions (staff_id, action, target_table, target_id, note) VALUES ($1, 'merge_patient', 'patients', $2, 'merged into the record that has this phone')`, [me.id, other.id]);
      } else {
        await t.query('UPDATE patients SET phone = $2, first_name = coalesce($3, first_name), last_name = coalesce($4, last_name) WHERE id = $1', [rq.patient_id, phone, first, last]);
        await t.query(`INSERT INTO staff_actions (staff_id, action, target_table, target_id, note) VALUES ($1, 'add_phone', 'patients', $2, NULL)`, [me.id, rq.patient_id]);
      }
    });
  } catch { ok = false; }
  revalidatePath('/'); revalidatePath('/chats'); revalidatePath('/patients'); revalidatePath(`/requests/${requestId}`);
  if (!ok) bail('link_failed');
}

// ---- Patient file: upload link and review (the patient's own page is app/intake/[token]) ----
export async function createUploadLink(patientId) {
  const me = await requireStaff();
  const { randomBytes } = await import('crypto');
  const { LINK_DAYS } = await import('./intake.js');
  await db.query('UPDATE patient_upload_links SET revoked_at = now() WHERE patient_id = $1 AND revoked_at IS NULL', [patientId]);
  const { rows: [l] } = await db.query(
    `INSERT INTO patient_upload_links (patient_id, token, created_by, expires_at) VALUES ($1, $2, $3, now() + make_interval(days => $4)) RETURNING id`,
    [patientId, randomBytes(24).toString('base64url'), me.id, LINK_DAYS]);
  await db.query(`INSERT INTO document_log (patient_id, document_id, actor, staff_id, action) VALUES ($1, NULL, 'staff', $2, 'link_created')`, [patientId, me.id]);
  await log(me.id, 'create_upload_link', 'patient_upload_links', l.id);
  revalidatePath(`/patients/${patientId}`);
}

export async function revokeUploadLink(patientId) {
  const me = await requireStaff();
  await db.query('UPDATE patient_upload_links SET revoked_at = now() WHERE patient_id = $1 AND revoked_at IS NULL', [patientId]);
  await log(me.id, 'revoke_upload_link', 'patients', patientId);
  revalidatePath(`/patients/${patientId}`);
}

export async function reviewDocument(patientId, docId) {
  const me = await requireStaff();
  await db.query('UPDATE patient_documents SET reviewed_by = $3, reviewed_at = now() WHERE id = $1 AND patient_id = $2 AND reviewed_at IS NULL', [docId, patientId, me.id]);
  await db.query(`INSERT INTO document_log (patient_id, document_id, actor, staff_id, action) VALUES ($1, $2, 'staff', $3, 'review')`, [patientId, docId, me.id]);
  revalidatePath(`/patients/${patientId}`);
}

export async function reviewIntake(patientId) {
  const me = await requireStaff();
  await db.query('UPDATE patient_intake SET reviewed_by = $2, reviewed_at = now() WHERE patient_id = $1', [patientId, me.id]);
  await log(me.id, 'review_intake', 'patients', patientId);
  revalidatePath(`/patients/${patientId}`);
}
