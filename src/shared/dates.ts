// dates.ts – Working with days. We write a date as text: "2026-12-04" (year-month-day).

export const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const MONTHS = ["Jan", "Feb", "März", "April", "Mai", "Juni", "Juli", "Aug", "Sept", "Okt", "Nov", "Dez"];

export const toText = (d: Date): string => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const toDate = (s: string): Date => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = (): string => toText(new Date());
export const addDays = (s: string, n: number): string => { const d = toDate(s); d.setDate(d.getDate() + n); return toText(d); };
export const daysBetween = (from: string, to: string): number => Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
export const pretty = (s: string): string => { const d = toDate(s); return WEEKDAYS[d.getDay()] + ", " + d.getDate() + ". " + MONTHS[d.getMonth()]; };
export const inDays = (n: number): string => (n === 0 ? "heute" : n === 1 ? "morgen" : n < 0 ? "vorbei" : "in " + n + " Tagen");
export const MONTH_NAMES = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
export const prettyLong = (s: string): string => { const d = toDate(s); return WEEKDAYS[d.getDay()] + ", " + d.getDate() + ". " + MONTHS[d.getMonth()] + " " + d.getFullYear(); };
// The first day of the month of a date: "2026-12-17" → "2026-12-01"
export const monthStart = (s: string): string => s.slice(0, 8) + "01";
// The same day one or more months later (or earlier with a negative n), always the 1st: for paging a calendar.
export const addMonths = (s: string, n: number): string => { const d = toDate(monthStart(s)); d.setMonth(d.getMonth() + n); return toText(d); };
// The 42 days (6 weeks, Monday first) a calendar shows for the month of a date.
export const monthGrid = (s: string): string[] => {
  const first = toDate(monthStart(s));
  const start = addDays(toText(first), -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};
