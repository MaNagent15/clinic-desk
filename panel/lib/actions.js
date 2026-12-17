'use server';
// Server actions for the panel forms. Each one checks the session and logs to staff_actions.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { db } from './db.js';
import { passwordMatches, startSession, endSession, requireStaff, requireAdmin } from './auth.js';
import { bookSlot, confirmAppointment, cancelAppointment, createCallback, reschedule, callbackNoAnswer } from './scheduler.js';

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
  revalidatePath('/'); revalidatePath('/callbacks');
}

export async function confirmAppt(appointmentId, back) {
  const me = await requireStaff();
  await confirmAppointment(db, { appointmentId, staffId: me.id });
  revalidatePath(back || '/calendar'); revalidatePath('/');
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
  if (/^demo-/.test(c.external_ref || '')) demo = true;        // seeded sample chat: nothing real to send to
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
