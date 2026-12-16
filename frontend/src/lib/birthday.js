export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// February allows 29: a birthday has no year
export const daysIn = (month) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(Number(month) || 1) - 1];
export const formatBirthday = (b) => (b && b.day && b.month ? `${b.day} ${MONTHS[b.month - 1]}` : null);
// Form state <-> API: { day: '', month: '' } means "no birthday"
export const birthdayForm = (b) => ({ day: b?.day ? String(b.day) : '', month: b?.month ? String(b.month) : '' });
export const birthdayBody = (f) => (f.day && f.month ? { day: Number(f.day), month: Number(f.month) } : null);
export const birthdayComplete = (f) => (!f.day && !f.month) || (f.day && f.month && Number(f.day) <= daysIn(f.month));
