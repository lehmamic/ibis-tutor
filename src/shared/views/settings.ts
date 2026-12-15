import type { AppMode, AppTheme, UpdateChannel, WeekStart } from '../contracts/settings.ts';

export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'none' }
  | { state: 'available'; version: string }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string };

export type UpdateView = {
  version: string;
  available: boolean;
  auto: boolean;
  autoFixed: boolean;
  channel: UpdateChannel;
  channelFixed: boolean;
  lastCheck: string | null;
  status: UpdateStatus;
};

export type SettingsView = {
  mode: AppMode | null;
  model: string;
  modelFixed: boolean;
  dataFolder: string;
  dataFolderFixed: boolean;
  dataFolderMissing: boolean;
  hasPassword: boolean;
  theme: AppTheme;
  weekStart: WeekStart;
  sourceSearch: boolean;
  rewards: boolean;
  version: string;
  adultProfile: string | null;
};
