// Small shared pieces so every page looks the same.
import Icon, { hasIcon } from './Icon.js';
// icon: a name from Icon.js ("bot", "mail", …) or any element.
export function PageHead({ icon, title, sub, tone = 'green' }) {
  return (
    <div className={'page-head tone-' + tone}>
      <span className="page-ic" aria-hidden="true">{typeof icon === 'string' && hasIcon(icon) ? <Icon name={icon} size={24} /> : icon}</span>
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    </div>
  );
}

// Empty list: say why, and offer the next useful step (action = { href, label }).
export function Empty({ image, children, action }) {
  return (
    <div className="empty">
      {image && <img src={`/images/${image}.png`} alt="" />}
      <div>{children}</div>
      {action && <a className="btn" href={action.href}>{action.label}</a>}
    </div>
  );
}

export const avatarOf = name => ([...(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1;
// Instagram senders we only know by a pseudonym (ig_test_123456) are shown as "Instagram user 123456".
export const igName = u => (/^ig_test_(\d+)$/.test(u) ? `کاربر اینستاگرام ${u.slice(8).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d])}` : u);
export const fullName = r => (r.first_name ? `${r.first_name} ${r.last_name || ''}`.trim() : r.instagram_username ? igName(r.instagram_username) : 'ناشناس');
export const CHANNEL_ICON = { phone: '📞', instagram: '📷', web: '🌐', sms: '💬', followup: '🩹' };

// First letter of the name on a soft colour (no photos: we do not know what a patient looks like).
export function Avatar({ name, badge }) {
  const n = String(name || '').replace(/^(دکتر|Dr\.)\s*/, '').trim();
  const letter = !n || n === 'ناشناس' || n.startsWith('کاربر اینستاگرام') ? '؟' : [...n][0];
  return <span className={'av av-' + avatarOf(n)} aria-hidden="true"><b>{letter}</b>{badge && <i>{badge}</i>}</span>;
}
