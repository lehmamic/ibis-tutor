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
export const monthStart = (s: string): string => s.slice(0, 8) + '01';
// Why the 1st: setMonth on the 31st would overflow into the month after.
export const addMonths = (s: string, n: number): string => {
  const d = toDate(monthStart(s));
  d.setMonth(d.getMonth() + n);
  return toText(d);
};
export const weekOrder = (first: number): number[] => Array.from({ length: 7 }, (_, i) => (first + i) % 7);
export const weekStartOf = (s: string, first: number): string => addDays(s, -((toDate(s).getDay() - first + 7) % 7));
export const monthGrid = (s: string, first = 1): string[] => {
  const start = weekStartOf(monthStart(s), first);
  const sixWeeksOfDays = 6 * 7;
  return Array.from({ length: sixWeeksOfDays }, (_, i) => addDays(start, i));
};

const RESET = new Intl.DateTimeFormat('de-CH', {
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const resetText = (iso: string): string => RESET.format(new Date(iso));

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
