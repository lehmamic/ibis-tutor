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
