// SettingsDeps.ts – What the settings and parents' use cases need: the settings, the parents' password and lock,
// the data folder, the app (version, colours, restart), and what a change of mode or folder touches.
import type { IAccessContext } from "../abstractions/IAccessContext.ts";
import type { IAppLifecycle } from "../abstractions/IAppLifecycle.ts";
import type { IAppMode } from "../abstractions/IAppMode.ts";
import type { IDataFolderLocation } from "../abstractions/IDataFolderLocation.ts";
import type { IIbisSessions } from "../abstractions/IIbisSessions.ts";
import type { IJobs } from "../abstractions/IJobs.ts";
import type { IKidStore } from "../abstractions/IKidStore.ts";
import type { IParentsLock, IParentsPassword } from "../abstractions/IParents.ts";
import type { ISettings } from "../abstractions/ISettings.ts";
import type { IUpdates } from "../abstractions/IUpdater.ts";
import type { IClaudeSetup } from "../abstractions/IClaudeSetup.ts";
import type { IWindow } from "../abstractions/IWindow.ts";
import type { ILogger } from "../abstractions/ILogger.ts";

export type SettingsDeps = {
  settings: ISettings;
  password: IParentsPassword;
  lock: IParentsLock;
  location: IDataFolderLocation;
  app: IAppLifecycle;
  mode: IAppMode;
  kids: IKidStore;
  jobs: IJobs;
  window: IWindow;
  ibis: IIbisSessions;
  access: IAccessContext;
  updates: IUpdates;
  setup: IClaudeSetup;
  logger: ILogger;
};
