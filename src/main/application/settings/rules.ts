import type { AppTheme, WeekStart } from '../../../shared/contracts/settings.ts';
import type { LessonApproval } from '../../domain/lessons/approval.ts';

export const validWeekStart = (d: unknown): d is WeekStart =>
  Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6;
// Why these characters: Claude Code takes aliases ("sonnet") or full names ("claude-sonnet-5-5"), also with brackets.
export const validModel = (m: unknown): m is string =>
  typeof m === 'string' && /^[a-z0-9][a-z0-9.\-[\]]{0,59}$/i.test(m);

export const SETTINGS_DEFAULTS: {
  theme: AppTheme;
  sourceSearch: boolean;
  lessonApproval: LessonApproval;
  rewards: boolean;
} = { theme: 'system', sourceSearch: true, lessonApproval: 'review', rewards: true };
