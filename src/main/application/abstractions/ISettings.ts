// ISettings.ts – The app's settings (settings.json in the data folder): kids or adults, the Claude model, the
// colours, the first day of the week, updates.
import type { AppMode, AppTheme, UpdateChannel, WeekStart } from '../../../shared/contracts/settings.ts';

// adultProfile: the id of the profile adults learn with (IAppMode.adultProfileId).
export type AppSettings = {
  mode?: AppMode;
  model?: string;
  theme?: AppTheme;
  weekStart?: WeekStart;
  updates?: UpdateSettings;
  adultProfile?: string;
};

// In settings.json. Missing values get a default when the app starts (auto: on, channel: see defaultChannel).
export type UpdateSettings = { auto?: boolean; channel?: UpdateChannel; lastCheck?: string };

export interface ISettings {
  current(): AppSettings;
  // null: nobody chose yet.
  mode(): AppMode | null;
  isAdults(): boolean;
  model(): string;
  // IBIS_TUTOR_MODEL is set: the model cannot be changed in the app.
  readonly modelFixed: boolean;
  theme(): AppTheme;
  weekStart(): WeekStart;
  save(change: AppSettings): Promise<AppSettings>;
  // What another data folder's settings.json says (null when it has none).
  modeIn(folder: string): Promise<AppMode | null>;
}
