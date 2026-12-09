// ISettings.ts – The app's settings (settings.json in the data folder).
import type { AppMode, AppTheme, UpdateChannel, WeekStart } from "../../../shared/contracts/settings.ts";

// adultProfile: the id of the profile adults learn with (see src/main/adultProfile.ts).
export type AppSettings = { mode?: AppMode; model?: string; theme?: AppTheme; weekStart?: WeekStart; updates?: UpdateSettings; adultProfile?: string };

// In settings.json. Missing values get a default when the app starts (auto: on, channel: see defaultChannel).
export type UpdateSettings = { auto?: boolean; channel?: UpdateChannel; lastCheck?: string };
