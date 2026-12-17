import type { WeekStart } from '../../../shared/contracts/settings.ts';

export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
