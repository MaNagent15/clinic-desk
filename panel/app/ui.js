// Small shared pieces so every page looks the same.
export function PageHead({ icon, title, sub, tone = 'green' }) {
  return (
    <div className={'page-head tone-' + tone}>
      <span className="page-ic" aria-hidden="true">{icon}</span>
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    </div>
  );
}

export function Empty({ image, children }) {
  return <div className="empty">{image && <img src={`/images/${image}.png`} alt="" />}{children}</div>;
}

export const avatarOf = name => ([...(name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1;
export const fullName = r => (r.first_name ? `${r.first_name} ${r.last_name || ''}`.trim() : r.instagram_username || 'ناشناس');
export const CHANNEL_ICON = { phone: '📞', instagram: '📷', web: '🌐', sms: '💬', followup: '🩹' };

export function Avatar({ name, badge }) {
  return <span className="av"><img src={`/images/avatar-${avatarOf(name)}.png`} alt="" />{badge && <i>{badge}</i>}</span>;
}
