import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { takeChat, releaseChat, sendChatMessage } from '@/lib/actions.js';
import { dateTime, CHANNEL_LABEL } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName, CHANNEL_ICON } from '../ui.js';

export const dynamic = 'force-dynamic';

const CH = { ...CHANNEL_LABEL, instagram: 'اینستاگرام (Direct)' };
const NOTE = {
  sent: ['ok', 'پیام در اینستاگرام فرستاده شد.'],
  sent_demo: ['ok', 'این گفتگوی نمونه‌ی نمایشی است؛ پیام فقط در پنل ذخیره شد و جایی فرستاده نشد.'],
  empty: ['alert', 'متن پیام خالی است.'],
  not_mine: ['alert', 'اول گفتگو را بردارید تا بتوانید جواب بدهید.'],
  window: ['alert', 'بیشتر از ۲۴ ساعت از آخرین پیام بیمار گذشته و اینستاگرام اجازه‌ی پیام دادن نمی‌دهد. از راه دیگری با او تماس بگیرید.'],
  no_key: ['alert', 'اتصال به اینستاگرام در این پنل تنظیم نشده است.'],
  send_failed: ['alert', 'پیام فرستاده نشد. دوباره امتحان کنید؛ اگر باز هم نشد، مستقیم در اینستاگرام جواب بدهید.'],
  not_instagram: ['alert', 'فقط به گفتگوی اینستاگرام می‌شود از اینجا جواب داد.'],
  taken_by_other: ['alert', 'همکار دیگری این گفتگو را برداشته است.'],
};
const SENDER = { patient: 'بیمار', agent: 'دستیار خودکار', staff: 'همکار' };

export default async function ChatsPage({ searchParams }) {
  await requireStaff();
  const { id, msg: note, ch } = await searchParams;
  const all = ch === 'all';
  const me = await requireStaff();
  const { rows: list } = await db.query(`
    SELECT c.id, c.channel, c.status, c.staff_owner, coalesce(s.name_fa, s.name) AS owner_name,
           c.last_patient_message_at > now() - interval '24 hours' AS in_window, m.sender AS last_sender, p.first_name, p.last_name, p.instagram_username, m.text AS last_text, m.sent_at
    FROM conversations c LEFT JOIN patients p ON p.id = c.patient_id
    JOIN LATERAL (SELECT text, sender, sent_at FROM messages WHERE conversation_id = c.id ORDER BY sent_at DESC LIMIT 1) m ON true
    LEFT JOIN staff s ON s.id = c.staff_owner
    WHERE $1::boolean OR c.channel = 'instagram'
    ORDER BY m.sent_at DESC LIMIT 100`, [all]);
  const cur = list.find(c => c.id === id) || list[0];
  const { rows: messages } = cur
    ? await db.query('SELECT sender, text, sent_at FROM messages WHERE conversation_id = $1 ORDER BY sent_at', [cur.id])
    : { rows: [] };
  return (
    <>
      <PageHead icon="message" tone="pink" title="دایرکت اینستاگرام" sub="پیام‌های دایرکت بیماران و جواب‌های دستیار. اگر گفتگو را بردارید، دستیار در آن ساکت می‌شود و خودتان از همین‌جا جواب می‌دهید." />
      {list.length === 0 ? <Empty image="empty-inbox">هنوز گفتگوی اینستاگرامی نیست. <a href="/demo/instagram">نمونه‌ی دایرکت را امتحان کنید.</a></Empty> : (
        <div className="chat">
          <div className="chat-list">
            <div className="chat-tabs">
              <a href="/chats" className={all ? '' : 'on'}>اینستاگرام</a>
              <a href="/chats?ch=all" className={all ? 'on' : ''}>همه‌ی کانال‌ها</a>
            </div>
            {list.map(c => (
              <a key={c.id} href={`/chats?id=${c.id}${all ? '&ch=all' : ''}`} className={'chat-row' + (cur.id === c.id ? ' on' : '')}>
                <Avatar name={fullName(c)} badge={CHANNEL_ICON[c.channel]} />
                <span><b>{fullName(c)}</b> <span className="small muted">{CH[c.channel] || c.channel}</span>{c.staff_owner ? <span className="badge P4"> با {c.owner_name}</span> : c.status === 'waiting_staff' && <span className="badge P2"> منتظر همکار</span>}{c.staff_owner && c.last_sender === 'patient' && <span className="badge P2"> پیام تازه</span>}<small>{c.last_text}</small></span>
              </a>
            ))}
          </div>
          <div className="chat-view">
            <div className="chat-title"><b>{fullName(cur)}</b> <span className="small muted">{CH[cur.channel] || cur.channel}</span></div>
            {note && NOTE[note] && <div className={NOTE[note][0]}>{NOTE[note][1]}</div>}
            {messages.map((m, i) => (
              <div key={i} className={'bubble ' + (m.sender === 'patient' ? 'patient' : m.sender === 'staff' ? 'staff' : 'agent')}>
                <span className="who-tag">{SENDER[m.sender]} · {dateTime(m.sent_at)}</span>
                <span dir="auto">{m.text}</span>
              </div>
            ))}
            {cur.channel === 'instagram' && (
              <div className="chat-reply">
                {!cur.staff_owner && (
                  <form action={takeChat.bind(null, cur.id)}>
                    <p className="small muted">دستیار خودکار الان در این گفتگو جواب می‌دهد. اگر بردارید، دستیار ساکت می‌شود (فقط در خطر جانی هنوز «۱۱۵» می‌گوید).</p>
                    <button type="submit">برداشتن گفتگو</button>
                  </form>
                )}
                {cur.staff_owner && cur.staff_owner !== me.id && (
                  <form action={takeChat.bind(null, cur.id)}>
                    <p className="small">این گفتگو را {cur.owner_name} برداشته است.</p>
                    <input type="hidden" name="force" value="1" /><button type="submit">گرفتن از او</button>
                  </form>
                )}
                {cur.staff_owner === me.id && (
                  <>
                    <form action={sendChatMessage.bind(null, cur.id)} className="stack">
                      <textarea name="text" dir="auto" placeholder={cur.in_window ? 'جواب خود را بنویسید…' : 'بیش از ۲۴ ساعت گذشته؛ اینستاگرام اجازه نمی‌دهد.'} disabled={!cur.in_window} maxLength={1000} required />
                      <div><button type="submit" disabled={!cur.in_window}>فرستادن</button></div>
                    </form>
                    <form action={releaseChat.bind(null, cur.id)}><button type="submit" className="ghost">پس دادن به دستیار</button></form>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
