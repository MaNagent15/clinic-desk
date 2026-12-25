'use client';
import { useEffect, useRef, useState } from 'react';

// All names, numbers and events below are fictional. Nothing here talks to a server.
const SCENARIOS = [
  {
    id: 'book', avatar: 1, label: 'گرفتن نوبت', icon: '📅',
    caller: 'ندا کریمی', number: '۰۹۱۲ ۰۰۰ ۰۰۰۱',
    lines: [
      ['agent', 'سلام، با کلینیک ارتوپدی سرو تماس گرفته‌اید. من دستیار هوشمند پذیرش هستم. چطور کمک کنم؟', 'تماس پاسخ داده شد'],
      ['patient', 'سلام، می‌خواهم برای درد زانو نوبت بگیرم.', 'درخواست: نوبت جدید'],
      ['agent', 'حتماً. لطفاً نام و نام خانوادگی و تاریخ تولدتان را بفرمایید.'],
      ['patient', 'ندا کریمی. ۱۲ مهر ۱۳۷۰.', 'بیمار شناسایی شد'],
      ['agent', 'ممنون خانم کریمی. نزدیک‌ترین وقت‌های مشاوره: شنبه ساعت ۱۰ یا یکشنبه ساعت ۱۴. کدام مناسب‌تر است؟', 'وقت‌های خالی پیدا شد'],
      ['patient', 'شنبه ساعت ۱۰ خوب است.'],
      ['agent', 'ثبت شد. شنبه ساعت ۱۰ برای شما پیشنهاد شد. همکاران ما تأیید نهایی را با پیامک اعلام می‌کنند. کار دیگری هست؟', 'نوبت پیشنهادی ثبت شد'],
      ['patient', 'نه، ممنون.'],
    ],
    result: { tone: 'ok', priority: 'P3', title: 'نوبت پیشنهاد شد', summary: 'مشاوره‌ی درد زانو، شنبه ساعت ۱۰.', outcome: 'منتظر تأیید پذیرش. تا تأیید یک انسان، نوبت قطعی نیست.', why: null },
  },
  {
    id: 'danger', avatar: 2, label: 'علامت خطر', icon: '🚨',
    caller: 'کیان رضایی', number: '۰۹۱۲ ۰۰۰ ۰۰۰۲',
    lines: [
      ['agent', 'سلام، با کلینیک ارتوپدی سرو تماس گرفته‌اید. من دستیار هوشمند پذیرش هستم. چطور کمک کنم؟', 'تماس پاسخ داده شد'],
      ['patient', 'دو روز پیش عمل کردم و الان درد شدید قفسه سینه دارم و نفسم بالا نمی‌آید.', 'علامت خطر پیدا شد', true],
      ['agent', 'لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید. من همین لحظه همکاران کلینیک را خبر می‌کنم.', 'هشدار فوری برای همکاران'],
    ],
    result: { tone: 'danger', priority: 'P1', title: 'اورژانس، بدون نوبت', summary: 'بعد از جراحی: درد قفسه سینه و تنگی نفس.', outcome: 'به بیمار گفته شد با ۱۱۵ تماس بگیرد. هشدار برای پذیرش و جراح رفت. نوبت داده نشد.', why: ['قانون: «درد قفسه سینه» و «تنگی نفس» در فهرست علائم خطر', 'این تشخیص با کد ثابت انجام شد، نه با حدس مدل زبانی', 'دستیار هیچ توصیه‌ی پزشکی نکرد'] },
  },
  {
    id: 'drop', avatar: 5, label: 'تماس قطع شد', icon: '📵',
    caller: 'شماره‌ی ناشناس', number: '۰۹۳۵ ۰۰۰ ۰۰۰۳',
    lines: [
      ['agent', 'سلام، با کلینیک ارتوپدی سرو تماس گرفته‌اید. من دستیار هوشمند پذیرش هستم. چطور کمک کنم؟', 'تماس پاسخ داده شد'],
      ['patient', 'سلام، می‌خواستم بپرسم که ...', 'درخواست ناقص'],
      ['system', 'ارتباط قطع شد', 'تماس قطع شد'],
    ],
    result: { tone: 'warn', priority: 'P3', title: 'گم نشد: تماس برگشتی ساخته شد', summary: 'تماس ناتمام از یک شماره‌ی ناشناس.', outcome: 'خودکار: تماس برگشتی برای پذیرش ثبت شد و ظرف ۱ دقیقه پیامک می‌رود. هیچ تماسی بدون نتیجه نمی‌ماند.', why: null },
  },
  {
    id: 'human', avatar: 3, label: 'درخواست انسان', icon: '🙋',
    caller: 'مریم احمدی', number: '۰۹۱۲ ۰۰۰ ۰۰۰۴',
    lines: [
      ['agent', 'سلام، با کلینیک ارتوپدی سرو تماس گرفته‌اید. من دستیار هوشمند پذیرش هستم. چطور کمک کنم؟', 'تماس پاسخ داده شد'],
      ['patient', 'ببخشید، ترجیح می‌دهم با خود منشی صحبت کنم.', 'درخواست صحبت با انسان'],
      ['agent', 'حتماً. شما را به پذیرش وصل می‌کنم. لطفاً چند لحظه صبر کنید.', 'انتقال به پذیرش'],
      ['system', 'پذیرش پاسخ داد. خلاصه‌ی تماس همراه آن رفت.', 'پذیرش تماس را گرفت'],
    ],
    result: { tone: 'ok', priority: 'P4', title: 'به پذیرش منتقل شد', summary: 'بیمار خواست با انسان صحبت کند.', outcome: 'تماس زنده به پذیرش وصل شد و بیمار مجبور نشد دوباره توضیح بدهد. اگر پذیرش پاسخ نمی‌داد، تماس برگشتی ساخته می‌شد.', why: null },
  },
];

const RING_MS = 1800;
const GAP_MS = 2200;
const fa = n => new Intl.NumberFormat('fa-IR').format(n);
const mmss = s => `${fa(String(Math.floor(s / 60)).padStart(2, '0'))}:${fa(String(s % 60).padStart(2, '0'))}`;

export default function DemoCall({ isOwner = false }) {
  const [sid, setSid] = useState('book');
  const [phase, setPhase] = useState('idle'); // idle | ringing | live | ended
  const [shown, setShown] = useState(0);
  const [secs, setSecs] = useState(0);
  const timers = useRef([]);
  const logRef = useRef(null);
  const sc = SCENARIOS.find(s => s.id === sid);

  // cost estimate (assumptions the owner can edit)
  const [calls, setCalls] = useState(300);
  const [avgMin, setAvgMin] = useState(3);
  const [usdPerMin, setUsdPerMin] = useState(0.15);
  const [rate, setRate] = useState(100000);
  const [lineFee, setLineFee] = useState(0);
  const [margin, setMargin] = useState(0);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);
  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => setSecs(x => x + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => { logRef.current?.scrollTo({ top: 99999, behavior: 'smooth' }); }, [shown]);

  function start() {
    clear(); setShown(0); setSecs(0); setPhase('ringing');
    timers.current.push(setTimeout(() => {
      setPhase('live');
      sc.lines.forEach((_, i) => timers.current.push(setTimeout(() => setShown(i + 1), i * GAP_MS)));
      timers.current.push(setTimeout(() => setPhase('ended'), sc.lines.length * GAP_MS + 1200));
    }, RING_MS));
  }
  function pick(id) { clear(); setSid(id); setPhase('idle'); setShown(0); setSecs(0); }

  const events = sc.lines.slice(0, shown).filter(l => l[2]);
  const danger = sc.lines.slice(0, shown).some(l => l[3]);
  const r = sc.result;
  const liveCostToman = Math.round((secs / 60) * usdPerMin * rate);
  const monthly = Math.round(calls * avgMin * usdPerMin * rate + lineFee);
  const billed = Math.round(monthly * (1 + margin / 100));
  const num = (set, step = 1) => e => set(Math.max(0, Number(e.target.value) || 0));

  return (
    <div className="demo">
      <header className="demo-head hero">
        <img className="brand-mark" src="/images/logo.png?v=2" alt="" />
        <div>
          <h1>دستیار هوشمند پذیرش، نمونه‌ی زنده</h1>
          <p className="sub">یک کلینیک ارتوپدی خیالی. یکی از ۴ حالت را انتخاب کنید و تماس را شروع کنید. در سمت چپ می‌بینید پذیرش همزمان چه چیزی روی صفحه‌اش دارد.</p>
        </div>
      </header>

      <div className="tabs">
        {SCENARIOS.map(s => (
          <button key={s.id} className={'tab' + (s.id === sid ? ' on' : '')} onClick={() => pick(s.id)}>{s.icon} {s.label}</button>
        ))}
      </div>

      <div className="demo-grid">
        <section className="phone" aria-label="تماس">
          <div className={'phone-top ' + phase}>
            {phase !== 'idle' && <img className="avatar" src={`/images/avatar-${sc.avatar}.png`} alt="" />}
            <div className="caller">{phase === 'idle' ? 'آماده‌ی تماس' : sc.caller}</div>
            <div className="small">{phase === 'idle' ? 'کلینیک ارتوپدی سرو' : sc.number}</div>
            <div className="state">
              {phase === 'idle' && '—'}
              {phase === 'ringing' && 'در حال زنگ خوردن…'}
              {phase === 'live' && <>در حال مکالمه · {mmss(secs)}</>}
              {phase === 'ended' && <>تماس تمام شد · {mmss(secs)}</>}
            </div>
          </div>
          <div className="log" ref={logRef}>
            {phase === 'idle' && <div className="hint">دکمه‌ی سبز را بزنید تا تماس برقرار شود.</div>}
            {sc.lines.slice(0, shown).map((l, i) => (
              <div key={i} className={'bubble ' + l[0]}>
                <span className="who-tag">{l[0] === 'agent' ? 'دستیار' : l[0] === 'patient' ? 'بیمار' : 'سیستم'}</span>
                {l[1]}
              </div>
            ))}
          </div>
          <div className="phone-bar">
            {(phase === 'idle' || phase === 'ended') && <button className="call-btn" onClick={start}>📞 {phase === 'ended' ? 'دوباره' : 'شروع تماس'}</button>}
            {(phase === 'ringing' || phase === 'live') && <button className="call-btn end" onClick={() => { clear(); setPhase('ended'); }}>قطع</button>}
            <span className="meter" title="برآورد هزینه‌ی همین تماس">هزینه‌ی این تماس (برآورد): {fa(liveCostToman)} تومان</span>
          </div>
        </section>

        <section className={'board' + (danger ? ' danger' : '')} aria-label="صفحه‌ی پذیرش">
          <h2>آنچه پذیرش همزمان می‌بیند</h2>
          {danger && <div className="alarm">🚨 علامت خطر: «درد شدید قفسه سینه». هشدار فوری ارسال شد.</div>}
          {phase === 'idle' && <div className="empty small"><img src="/images/empty-phone.png" alt="" />هنوز تماسی نیست.</div>}
          {phase !== 'idle' && (
            <>
              <div className="timeline">
                {events.map((e, i) => (
                  <div key={i} className={'ev' + (e[3] ? ' hot' : '')}><i />{e[2]}</div>
                ))}
              </div>
              {phase === 'ended' && (
                <div className={'result ' + r.tone}>
                  <div className="row"><b>{r.title}</b><span className={'badge ' + r.priority}>{r.priority}</span></div>
                  <p>{r.summary}</p>
                  <p><b>نتیجه:</b> {r.outcome}</p>
                  {r.why && (
                    <details open>
                      <summary>چرا این اولویت؟</summary>
                      <ul>{r.why.map(w => <li key={w}>{w}</li>)}</ul>
                    </details>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <section className="card cost">
        <h2>برآورد هزینه‌ی ماهانه</h2>
        <p className="small muted">این اعداد نمونه‌اند و قابل ویرایش، نه قیمت قطعی. هزینه‌ی تماس می‌تواند مستقیم از صاحب کلینیک گرفته شود. قیمت واقعی بعد از انتخاب خط تلفن و سرویس صدا تعیین می‌شود.</p>
        <div className="cost-grid">
          <label>تماس در ماه<input type="number" value={calls} onChange={e => setCalls(Math.max(0, Number(e.target.value) || 0))} /></label>
          <label>میانگین دقیقه‌ی هر تماس<input type="number" step="0.5" value={avgMin} onChange={num(setAvgMin)} /></label>
          <label>هزینه‌ی دقیقه‌ی دستیار (دلار)<input type="number" step="0.01" value={usdPerMin} onChange={num(setUsdPerMin)} /></label>
          <label>نرخ دلار (تومان)<input type="number" value={rate} onChange={num(setRate)} /></label>
          <label>اجاره‌ی ماهانه‌ی خط (تومان)<input type="number" value={lineFee} onChange={num(setLineFee)} /></label>
          {isOwner && <label>سود شما (درصد)<input type="number" value={margin} onChange={num(setMargin)} /></label>}
        </div>
        <div className="cost-out">
          <div><span className="small muted">هزینه‌ی تمام‌شده در ماه</span><b>{fa(monthly)} تومان</b></div>
          {isOwner && <div><span className="small muted">مبلغ صورت‌حساب صاحب کلینیک</span><b>{fa(billed)} تومان</b></div>}
          <div><span className="small muted">هزینه‌ی هر تماس</span><b>{fa(calls ? Math.round((isOwner ? billed : monthly) / calls) : 0)} تومان</b></div>
        </div>
      </section>

      <p className="small muted foot">داده‌ی این صفحه خیالی است و هیچ اطلاعات بیمار واقعی در آن نیست. دستیار توصیه‌ی پزشکی نمی‌کند و نوبت تا تأیید یک انسان قطعی نیست.</p>
    </div>
  );
}
