import type { AppMode, AppTheme, UpdateChannel, WeekStart } from '../../../shared/contracts/settings.ts';
import type { LessonApproval } from '../../domain/lessons/approval.ts';
import type { AmountChanges, AmountEdits } from '../../domain/practice/amounts.ts';

export type AppSettings = {
  mode?: AppMode;
  model?: string;
  theme?: AppTheme;
  weekStart?: WeekStart;
  updates?: UpdateSettings;
  adultProfile?: string;
  sourceSearch?: boolean;
  lessonApproval?: LessonApproval;
  rewards?: boolean;
  amounts?: AmountChanges;
};

export type SettingsChange = Omit<AppSettings, 'amounts'> & { amounts?: AmountEdits };

export type UpdateSettings = { auto?: boolean; channel?: UpdateChannel; lastCheck?: string };

export interface ISettings {
  current(): AppSettings;
  mode(): AppMode | null;
  isAdults(): boolean;
  model(): string;
  readonly modelFixed: boolean;
  theme(): AppTheme;
  weekStart(): WeekStart;
  sourceSearch(): boolean;
  lessonApproval(): LessonApproval;
  rewards(): boolean;
  amounts(): AmountChanges;
  save(change: SettingsChange): Promise<AppSettings>;
  modeIn(folder: string): Promise<AppMode | null>;
}
