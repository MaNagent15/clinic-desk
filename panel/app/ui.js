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
