import type { WeekStart } from '../../../shared/contracts/settings.ts';

export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
export const validModel = (m: unknown): m is string =>
  typeof m === 'string' && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);
