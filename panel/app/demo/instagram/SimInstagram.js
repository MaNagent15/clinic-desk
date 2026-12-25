'use client';
import { useEffect, useRef, useState } from 'react';
import { simSend, newSimSession } from './actions.js';

const PRIORITY = { P1: 'اورژانس', P2: 'همان روز', P3: 'این هفته', P4: 'عادی' };
const TYPE = { new_appointment: 'نوبت جدید', reschedule: 'جابه‌جایی نوبت', cancel: 'لغو نوبت', question: 'سؤال', post_op: 'بعد از عمل', complaint: 'شکایت', urgent: 'فوری', other: 'سایر' };
const ERR = {
  unavailable: 'الان اتصال به دستیار برقرار نیست. چند دقیقه بعد دوباره امتحان کنید.',
  limited: 'تعداد پیام‌ها زیاد شد. کمی بعد دوباره امتحان کنید.',
  bad_session: 'گفتگو را از نو شروع کنید.',
};
const IDEAS = ['آدرس و ساعت کاری کلینیک؟', 'می‌خوام نوبت بگیرم', 'عمل هالوکس والگوس چطور انجام می‌شه؟', 'زانو درد دارم', 'دو روز پیش عمل کردم و درد شدید قفسه سینه دارم'];
const faNum = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

export default function SimInstagram({ isStaff }) {
  const [session, setSession] = useState(null);
  const [msgs, setMsgs] = useState([]);        // { from: 'me' | 'clinic', text }
  const [seen, setSeen] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const box = useRef(null);

  useEffect(() => { (async () => setSession(sessionStorage.getItem('simSession') || await newSimSession()))(); }, []);
  useEffect(() => { if (session) sessionStorage.setItem('simSession', session); }, [session]);
  useEffect(() => { box.current?.scrollTo({ top: 99999, behavior: 'smooth' }); }, [msgs, busy]);

  async function send(t) {
    const v = (t ?? text).trim();
    if (!v || busy || !session) return;
    setNote(''); setText(''); setBusy(true);
    setMsgs(m => [...m, { from: 'me', text: v }]);
    const r = await simSend(session, v);
    setBusy(false);
    if (r.error) { setNote(ERR[r.error] || 'خطا'); return; }
    if (r.reply) setMsgs(m => [...m, { from: 'clinic', text: r.reply.text, staff: r.reply.sender === 'staff' }]);
    else setNote(r.seen && r.seen.held ? 'یکی از همکاران گفتگو را برداشته است؛ دستیار خودکار ساکت است.' : 'دستیار جواب نداد. دوباره امتحان کنید.');
    if (r.seen) setSeen(r.seen);
  }
  async function restart() { sessionStorage.removeItem('simSession'); setMsgs([]); setSeen(null); setNote(''); setSession(await newSimSession()); }

  const patient = seen && [seen.first_name, seen.last_name].filter(Boolean).join(' ');
  return (
    <div className="demo">
      <header className="demo-head hero">
        <img className="brand-mark" src="/images/logo.png?v=2" alt="" />
        <div>
          <h1>دایرکت اینستاگرام کلینیک، نمونه‌ی زنده</h1>
          <p className="sub">مثل یک بیمار برای کلینیک خیالی «سرو» پیام بدهید. پیام شما به همان دستیار واقعی می‌رسد و کنار گفتگو (در موبایل پایین آن) می‌بینید پذیرش چه چیزی می‌بیند.</p>
        </div>
      </header>

      <div className="demo-grid">
        <section className="ig" aria-label="دایرکت">
          <div className="ig-top">
            <img className="avatar" src="/images/logo.png?v=2" alt="" />
            <div><b>کلینیک ارتوپدی سرو</b><small>اینستاگرام · نمونه‌ی نمایشی</small></div>
            <button className="ghost" onClick={restart} type="button">گفتگوی تازه</button>
          </div>
          <div className="ig-log" ref={box}>
            {msgs.length === 0 && <p className="small muted ig-hint">یکی از نمونه‌ها را بزنید یا پیام خودتان را بنویسید.</p>}
            {msgs.map((m, i) => (
              <div key={i} className={'ig-b ' + m.from}><span dir="auto">{m.text}</span></div>
            ))}
            {busy && <div className="ig-b clinic typing"><span>در حال نوشتن…</span></div>}
          </div>
          {note && <div className="ig-note">{note}</div>}
          <div className="ig-ideas">{IDEAS.map(t => <button key={t} type="button" className="chip" disabled={busy || !session} onClick={() => send(t)}>{t}</button>)}</div>
          <form className="ig-form" onSubmit={e => { e.preventDefault(); send(); }}>
            <input dir="auto" value={text} onChange={e => setText(e.target.value)} placeholder="پیام…" maxLength={300} />
            <button type="submit" disabled={busy || !session || !text.trim()}>ارسال</button>
          </form>
          <p className="small muted ig-foot">اطلاعات واقعی ننویسید. برای نوبت، نام و شماره‌ی خیالی بدهید.</p>
        </section>

        <section className="card side-view">
          <h2>پذیرش کلینیک چه می‌بیند</h2>
          {!seen ? <p className="small muted">بعد از اولین پیام، درخواستی که برای همکاران ساخته می‌شود اینجا نشان داده می‌شود.</p> : (
            <>
              <p className="small">بیمار: <b>{patient || 'هنوز نام او را نمی‌دانیم'}</b>{seen.phone && <span className="muted" dir="ltr"> · {seen.phone}</span>}</p>
              {seen.requests.length === 0
                ? <p className="small muted">برای این پیام‌ها درخواستی ساخته نشد: دستیار خودش جواب داده است.</p>
                : seen.requests.map((r, i) => (
                  <div key={i} className="sim-req">
                    <span className={'badge ' + r.priority}>{PRIORITY[r.priority]}</span> <b>{TYPE[r.type] || r.type}</b>
                    <div className="small" dir="auto">{r.summary}</div>
                  </div>
                ))}
              {seen.requests.some(r => r.priority === 'P1') && <p className="warn">علامت خطر پیدا شد: به بیمار گفته شد با ۱۱۵ تماس بگیرد و برای همکاران هشدار فوری رفت. نوبت داده نمی‌شود.</p>}
              {isStaff && <p className="small"><a href={`/chats?id=${seen.conversation_id}`}>همین گفتگو در پنل</a></p>}
            </>
          )}
          <p className="small muted" style={{ marginBottom: 0 }}>دستیار توصیه‌ی پزشکی نمی‌کند. برای سؤال عمومی فقط پاسخ کلی می‌دهد و بیمار را به ویزیت ارجاع می‌دهد. نوبت تا تأیید یک انسان قطعی نیست.</p>
        </section>
      </div>
    </div>
  );
}
