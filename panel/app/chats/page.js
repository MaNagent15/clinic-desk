import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { dateTime, CHANNEL_LABEL } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName, CHANNEL_ICON } from '../ui.js';

export const dynamic = 'force-dynamic';

const CH = { ...CHANNEL_LABEL, instagram: 'اینستاگرام (Direct)' };
const SENDER = { patient: 'بیمار', agent: 'دستیار خودکار', staff: 'همکار' };

export default async function ChatsPage({ searchParams }) {
  await requireStaff();
  const { id } = await searchParams;
  const { rows: list } = await db.query(`
    SELECT c.id, c.channel, c.status, p.first_name, p.last_name, p.instagram_username, m.text AS last_text, m.sent_at
    FROM conversations c LEFT JOIN patients p ON p.id = c.patient_id
    JOIN LATERAL (SELECT text, sent_at FROM messages WHERE conversation_id = c.id ORDER BY sent_at DESC LIMIT 1) m ON true
    ORDER BY m.sent_at DESC LIMIT 100`);
  const cur = list.find(c => c.id === id) || list[0];
  const { rows: messages } = cur
    ? await db.query('SELECT sender, text, sent_at FROM messages WHERE conversation_id = $1 ORDER BY sent_at', [cur.id])
    : { rows: [] };
  return (
    <>
      <PageHead icon="💬" tone="pink" title="دایرکت اینستاگرام" sub="پیام‌های دایرکت بیماران و جواب‌های دستیار. پاسخ دادن از داخل پنل در مرحله‌ی بعد اضافه می‌شود." />
      {list.length === 0 ? <Empty image="empty-inbox">هنوز گفتگویی نیست.</Empty> : (
        <div className="chat">
          <div className="chat-list">
            {list.map(c => (
              <a key={c.id} href={`/chats?id=${c.id}`} className={'chat-row' + (cur.id === c.id ? ' on' : '')}>
                <Avatar name={fullName(c)} badge={CHANNEL_ICON[c.channel]} />
                <span><b>{fullName(c)}</b> <span className="small muted">{CH[c.channel] || c.channel}</span>{c.status === 'waiting_staff' && <span className="badge P2"> منتظر همکار</span>}<small>{c.last_text}</small></span>
              </a>
            ))}
          </div>
          <div className="chat-view">
            <div className="chat-title"><b>{fullName(cur)}</b> <span className="small muted">{CH[cur.channel] || cur.channel}</span></div>
            {messages.map((m, i) => (
              <div key={i} className={'bubble ' + (m.sender === 'patient' ? 'patient' : 'agent')}>
                <span className="who-tag">{SENDER[m.sender]} · {dateTime(m.sent_at)}</span>
                <span dir="auto">{m.text}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
