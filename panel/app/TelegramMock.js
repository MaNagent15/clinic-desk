// The look of a staff alert in a Telegram chat. Used by the panel preview and by the public demo.
export function AlertBubble({ priority, name, summary, time, children }) {
  return (
    <div className={'tg-msg ' + priority}>
      <div className="tg-head">{priority === 'P1' ? '🚨 اورژانس (P1)' : '⚠️ همان روز (P2)'}</div>
      <div><b>{name || 'ناشناس'}</b>: {summary}</div>
      {priority === 'P1' && <div className="small">به بیمار گفته شد با ۱۱۵ تماس بگیرد.</div>}
      <div className="tg-foot"><span>{children}</span><time>{time}</time></div>
    </div>
  );
}
