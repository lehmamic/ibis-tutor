import type { AppTheme } from '../../../shared/contracts/settings.ts';

export interface IAppLifecycle {
  version(): string;
  applyTheme(theme: AppTheme): void;
  // Why wait: the answer to the request must still reach the window before the app quits.
  restart(afterMs: number): void;
  openVoiceSettings(): Promise<boolean>;
  pickFolder(): Promise<string | null>;
  saveFileAs(defaultName: string): Promise<string | null>;
}
