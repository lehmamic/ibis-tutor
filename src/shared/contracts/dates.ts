// dates.ts – Working with days. We write a date as text: "2026-12-04" (year-month-day).

export const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS = ['Jan', 'Feb', 'März', 'April', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'];

export const toText = (d: Date): string =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const toDate = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const today = (): string => toText(new Date());
export const addDays = (s: string, n: number): string => {
  const d = toDate(s);
  d.setDate(d.getDate() + n);
  return toText(d);
};
export const daysBetween = (from: string, to: string): number =>
  Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
export const pretty = (s: string): string => {
  const d = toDate(s);
  return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()];
};
export const inDays = (n: number): string =>
  n === 0 ? 'heute' : n === 1 ? 'morgen' : n < 0 ? 'vorbei' : 'in ' + n + ' Tagen';
export const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
export const prettyLong = (s: string): string => {
  const d = toDate(s);
  return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + '. ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
};
// The first day of the month of a date: "2026-12-17" → "2026-12-01"
export const monthStart = (s: string): string => s.slice(0, 8) + '01';
// The same day one or more months later (or earlier with a negative n), always the 1st: for paging a calendar.
export const addMonths = (s: string, n: number): string => {
  const d = toDate(monthStart(s));
  d.setMonth(d.getMonth() + n);
  return toText(d);
};
// The seven day numbers (like Date.getDay(), 0 = Sunday) in the order of a week that starts on `first`.
// weekOrder(1) → [1, 2, 3, 4, 5, 6, 0] (Monday first)
export const weekOrder = (first: number): number[] => Array.from({ length: 7 }, (_, i) => (first + i) % 7);
// The first day of the week a date is in, for weeks that start on `first` (1 = Monday).
export const weekStartOf = (s: string, first: number): string => addDays(s, -((toDate(s).getDay() - first + 7) % 7));
// The 42 days (6 weeks) a calendar shows for the month of a date, starting on the week day `first` (1 = Monday).
export const monthGrid = (s: string, first = 1): string[] => {
  const start = weekStartOf(monthStart(s), first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

// How long ago something happened, short: «gerade eben», «vor 4 Min.», «vor 2 Std.», «gestern», else the date («3. Nov»).
export const ago = (iso: string, now: Date = new Date()): string => {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (Number.isNaN(minutes)) return '';
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  if (minutes < 24 * 60 && then.getDate() === now.getDate()) return `vor ${Math.floor(minutes / 60)} Std.`;
  const days = daysBetween(toText(then), toText(now));
  if (days === 1) return 'gestern';
  return (
    then.getDate() +
    '. ' +
    MONTHS[then.getMonth()] +
    (then.getFullYear() === now.getFullYear() ? '' : ' ' + then.getFullYear())
  );
};
