import type { AppTheme, WeekStart } from '../../../shared/contracts/settings.ts';
import type { LessonApproval } from '../../domain/lessons/approval.ts';

export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;

export const SETTINGS_DEFAULTS: {
  theme: AppTheme;
  sourceSearch: boolean;
  lessonApproval: LessonApproval;
  rewards: boolean;
} = { theme: 'system', sourceSearch: true, lessonApproval: 'review', rewards: true };
