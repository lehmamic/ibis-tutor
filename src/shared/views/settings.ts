// settings.ts – The parents' settings and the updates as the window shows them.
import type { AppMode, AppTheme, UpdateChannel, WeekStart } from "../contracts/settings.ts";

export type UpdateStatus =
  | { state: "idle" }                                  // not checked yet
  | { state: "checking" }
  | { state: "none" }                                  // this is the newest version
  | { state: "available"; version: string }            // found, not downloaded yet (auto updates off)
  | { state: "downloading"; version: string; percent: number }
  | { state: "ready"; version: string }                // downloaded: a restart installs it
  | { state: "error"; message: string };

export type UpdateView = {
  version: string;          // the version running now
  available: boolean;       // false while developing: the app cannot update itself
  auto: boolean;
  autoFixed: boolean;       // IBIS_AUTO_UPDATE is set
  channel: UpdateChannel;
  channelFixed: boolean;    // IBIS_UPDATE_CHANNEL is set
  lastCheck: string | null; // ISO time of the last check that worked
  status: UpdateStatus;
};

// What the settings page shows.
export type SettingsView = {
  mode: AppMode | null;    // null: the very first start, nobody chose yet
  model: string;
  modelFixed: boolean;     // IBIS_TUTOR_MODEL is set: the model cannot be changed in the app
  dataFolder: string;
  dataFolderFixed: boolean; // IBIS_HOME is set: the folder cannot be changed in the app
  dataFolderMissing: boolean; // the chosen folder is not there: the app shows only a message
  hasPassword: boolean;
  theme: AppTheme;
  weekStart: WeekStart;
  version: string;
  adultProfile: string | null; // mode "adults": the id of the profile adults learn with (kids/default)
};
