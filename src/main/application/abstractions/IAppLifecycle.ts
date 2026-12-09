// IAppLifecycle.ts – The app itself: its version, its colours, a restart, and the system's folder dialog.
import type { AppTheme } from "../../../shared/contracts/settings.ts";

export interface IAppLifecycle {
  version(): string;
  applyTheme(theme: AppTheme): void;
  // Starts the app again after a short wait (the answer still reaches the window first).
  restart(afterMs: number): void;
  // The system's dialog to pick a folder; null when cancelled.
  pickFolder(): Promise<string | null>;
}
