// Which menu items each role sees. View only: the menu hides pages a role does not need
// (real access control comes with personal logins). null = everything.
export const MENU_FOR = {
  admin: null,
  front_desk: ['/', '/calls', '/approvals', '/patients', '/chats', '/sms', '/followup', '/calendar', '/reports'],
  surgeon: ['/calendar', '/patients', '/followup'],
  physio: ['/calendar', '/patients', '/followup'],
};
// Bottom bar on a phone: [href, icon, label, count key]; at most 4 (+ «بیشتر»).
export const BOTTOM_FOR = {
  admin: [['/', 'inbox', 'صندوق', 'urgent'], ['/chats', 'message', 'دایرکت'], ['/calendar', 'calendar', 'تقویم'], ['/calls', 'phone', 'تماس‌ها', 'callbacks']],
  front_desk: [['/', 'inbox', 'صندوق', 'urgent'], ['/chats', 'message', 'دایرکت'], ['/calendar', 'calendar', 'تقویم'], ['/calls', 'phone', 'تماس‌ها', 'callbacks']],
  surgeon: [['/calendar', 'calendar', 'تقویم'], ['/patients', 'users', 'بیماران'], ['/followup', 'activity', 'پیگیری']],
  physio: [['/calendar', 'calendar', 'تقویم'], ['/patients', 'users', 'بیماران'], ['/followup', 'activity', 'پیگیری']],
};
export const HOME_FOR = { admin: '/', front_desk: '/', surgeon: '/calendar', physio: '/calendar' };
