'use client';
import { useState } from 'react';
import { AlertBubble } from '../../TelegramMock.js';

const SAMPLES = [
  { priority: 'P1', name: 'کیان رضایی', summary: 'درد قفسه سینه و تنگی نفس، دو روز بعد از عمل', button: '🚨 پیام خطر از اینستاگرام' },
  { priority: 'P2', name: 'پریسا نوری', summary: 'تب و قرمزی زخم، روز چهارم بعد از تعویض زانو', button: '🌡️ تب بعد از عمل' },
];

export default function AlertDemo() {
  const [items, setItems] = useState([]);
  const add = s => setItems(l => [...l, { ...s, id: l.length + 1, taken: false, time: new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date()) }]);
  const take = id => setItems(l => l.map(x => (x.id === id ? { ...x, taken: true } : x)));
  return (
    <div className="demo">
      <header className="demo-head hero">
        <img className="brand-mark" src="/images/logo.png?v=2" alt="" />
        <div>
          <h1>هشدار فوری به همکاران، نمونه</h1>
          <p className="sub">وقتی بیمار علامت خطر می‌گوید، همکاران همان لحظه در گروهشان خبردار می‌شوند. دکمه‌ای را بزنید.</p>
        </div>
      </header>
      <div className="tabs">{SAMPLES.map(s => <button key={s.priority} className="tab" onClick={() => add(s)}>{s.button}</button>)}</div>
      <div className="tg-phone">
        <div className="tg-bar">✈️ همکاران کلینیک سرو <small>نمونه، تلگرام واقعی نیست</small></div>
        <div className="tg">
          {items.length === 0 && <div className="hint">هنوز هشداری نیامده.</div>}
          {items.map(x => (
            <AlertBubble key={x.id} priority={x.priority} name={x.name} summary={x.summary} time={x.time}>
              {x.taken ? <b>✔ پذیرش برداشت</b> : <button className="primary" onClick={() => take(x.id)}>من رسیدگی می‌کنم</button>}
            </AlertBubble>
          ))}
        </div>
      </div>
      <p className="small muted foot">داده‌ی این صفحه خیالی است. دستیار توصیه‌ی پزشکی نمی‌کند.</p>
    </div>
  );
}
