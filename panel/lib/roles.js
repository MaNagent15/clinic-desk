// Which pages exist, and which roles may open each one. The pages list is the single source for the menu,
// the access check and the settings table on «همکاران و نقش‌ها». The live choice is stored in the database
// (table role_access); DEFAULT_ACCESS is only the starting point. Safe to import in browser code.
export const PAGES = [
  ['/', 'صندوق ورودی'],
  ['/today', 'برنامه‌ی امروز'],
  ['/calls', 'تماس‌ها و تماس برگشتی'],
  ['/approvals', 'تأیید نوبت‌ها'],
  ['/patients', 'پرونده‌ی بیماران'],
  ['/chats', 'دایرکت اینستاگرام'],
  ['/sms', 'پیامک‌ها'],
  ['/followup', 'پیگیری بعد از عمل'],
  ['/calendar', 'تقویم نوبت‌ها'],
  ['/reports', 'گزارش‌ها'],
  ['/agents', 'دستیارها'],
  ['/staff', 'همکاران و نقش‌ها'],
  ['/demo', 'نمونه‌ها و هشدار (نمایشی)'],
];
export const PAGE_KEYS = PAGES.map(([k]) => k);
// The same pages in sections, for the access table (a section can be ticked in one go).
export const PAGE_SECTIONS = [
  ['کارهای امروز', ['/today', '/', '/calls', '/approvals']],
  ['بیماران و گفتگوها', ['/patients', '/chats', '/sms', '/followup']],
  ['برنامه و گزارش', ['/calendar', '/reports']],
  ['مدیریت', ['/agents', '/staff']],
  ['نمایشی', ['/demo']],
];
export const ADMIN_ONLY = ['/staff'];                       // never given to other roles
export const ROLES = ['admin', 'front_desk', 'surgeon', 'physio'];

export const DEFAULT_ACCESS = {
  front_desk: ['/today', '/', '/calls', '/approvals', '/patients', '/chats', '/sms', '/followup', '/calendar', '/reports'],
  surgeon: ['/today', '/calendar', '/patients', '/followup'],
  physio: ['/today', '/calendar', '/patients', '/followup'],
};

// The access key of a path, or null for pages everyone may open (login, patient link, demo APIs, no-access page).
export function pageKey(path) {
  if (path === '/' || path.startsWith('/requests')) return '/';
  if (path === '/alerts' || path === '/demo' || path.startsWith('/demo/')) return '/demo';
  const hit = PAGE_KEYS.find(k => k !== '/' && k !== '/demo' && (path === k || path.startsWith(k + '/')));
  return hit || null;
}

// First page a person may open (where «/» sends them when they cannot see the inbox).
const HOME_ORDER = ['/', '/today', '/calendar', '/calls', '/approvals', '/patients', '/followup', '/chats', '/sms', '/reports', '/agents'];
export const firstAllowed = allow => HOME_ORDER.find(k => allow.includes(k)) || null;

// Phone bottom bar: the first four of these that the role may open.
export const BOTTOM_CANDIDATES = [['/', 'inbox', 'صندوق', 'urgent'], ['/chats', 'message', 'دایرکت'], ['/calendar', 'calendar', 'تقویم'], ['/calls', 'phone', 'تماس‌ها', 'callbacks'],
  ['/patients', 'users', 'بیماران'], ['/followup', 'activity', 'پیگیری'], ['/approvals', 'calendarCheck', 'تأیید']];
