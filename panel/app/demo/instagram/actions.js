'use server';
// Instagram chat simulator. A visitor types as if on Instagram; the message goes through the REAL A2 pipeline
// (signed webhook to n8n → triage → reply stored in the database), so nothing here is scripted.
// The only difference: the reply is read from the database instead of being sent to Instagram.
import { createHmac, randomInt } from 'crypto';
import { headers } from 'next/headers';
import { db } from '@/lib/db.js';

const HITS = globalThis.__simHits || (globalThis.__simHits = new Map());   // key → timestamps (in memory; enough for one server)
const HOUR = 3600e3;
const limited = (key, max) => {
  const now = Date.now();
  const recent = (HITS.get(key) || []).filter(t => now - t < HOUR);
  if (recent.length >= max) { HITS.set(key, recent); return true; }
  HITS.set(key, [...recent, now]);
  return false;
};

export async function newSimSession() {
  return String(randomInt(1e9, 9e9));            // 10 digits; becomes the fake sender id and the chat id
}

export async function simSend(session, rawText) {
  const url = process.env.ZERNIO_WEBHOOK_URL, secret = process.env.ZERNIO_WEBHOOK_SECRET, account = process.env.ZERNIO_ACCOUNT_ID;
  if (!url || !secret || !account) return { error: 'unavailable' };
  if (!/^\d{10}$/.test(session || '')) return { error: 'bad_session' };
  const text = String(rawText || '').trim().slice(0, 300);
  if (!text) return { error: 'empty' };
  const h = await headers();
  const ip = (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  if (limited('s:' + session, 40) || limited('ip:' + ip, 80) || limited('all', 600)) return { error: 'limited' };

  const ref = 'sim-' + session;
  const { rows: pre } = await db.query(
    `SELECT c.id, (SELECT count(*) FROM messages m WHERE m.conversation_id = c.id AND m.direction = 'outgoing') AS outs
     FROM conversations c WHERE c.channel = 'instagram' AND c.external_ref = $1`, [ref]);
  const before = pre[0] ? Number(pre[0].outs) : 0;
  const payload = {
    id: 'evt-' + Date.now(), event: 'message.received', timestamp: new Date().toISOString(),
    message: {
      id: 'sim-m-' + Date.now(), conversationId: ref, platform: 'instagram', platformMessageId: 'sim-pm-' + session + '-' + Date.now(),
      direction: 'incoming', text: (pre[0] ? '' : 'CLINIC-TEST ') + text,         // a new chat opens with the test phrase, which the page hides
      sender: { id: '66' + session, username: 'sim_visitor' }, sentAt: new Date().toISOString(),
    },
    conversation: { id: ref }, account: { accountId: account },
  };
  const raw = JSON.stringify(payload);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-zernio-signature': createHmac('sha256', secret).update(raw).digest('hex') }, body: raw, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { error: 'unavailable' };
  } catch { return { error: 'unavailable' }; }

  let reply = null;
  for (let i = 0; i < 45 && !reply; i++) {                                         // up to ~27 s
    await new Promise(r => setTimeout(r, 600));
    const { rows } = await db.query(
      `SELECT m.text, m.sender FROM messages m JOIN conversations c ON c.id = m.conversation_id
       WHERE c.channel = 'instagram' AND c.external_ref = $1 AND m.direction = 'outgoing' ORDER BY m.sent_at OFFSET $2 LIMIT 1`, [ref, before]);
    if (rows[0]) reply = { text: rows[0].text, sender: rows[0].sender };
  }
  const { rows: seen } = await db.query(
    `SELECT c.id AS conversation_id, c.staff_owner IS NOT NULL AS held, p.first_name, p.last_name, p.phone,
            (SELECT coalesce(jsonb_agg(jsonb_build_object('priority', r.priority, 'type', r.type, 'summary', r.summary) ORDER BY r.created_at), '[]'::jsonb)
               FROM requests r JOIN events e ON e.id = r.event_id WHERE e.conversation_id = c.id) AS requests
     FROM conversations c LEFT JOIN patients p ON p.id = c.patient_id WHERE c.channel = 'instagram' AND c.external_ref = $1`, [ref]);
  return { reply, seen: seen[0] || null };
}
