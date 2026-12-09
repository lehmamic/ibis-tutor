// KidDeps.ts – What the kid use cases need from outside: the kids' folders, the mode, Ibis (stopped for a deleted
// kid), Claude (an avatar), the event log, the clock.
import type { IAppMode } from "../abstractions/IAppMode.ts";
import type { IClock } from "../abstractions/IClock.ts";
import type { IDataFolderLocation } from "../abstractions/IDataFolderLocation.ts";
import type { IEventLog } from "../abstractions/IEventLog.ts";
import type { IIbisSessions } from "../abstractions/IIbisSessions.ts";
import type { IJobs } from "../abstractions/IJobs.ts";
import type { IKidStore } from "../abstractions/IKidStore.ts";

export type KidDeps = {
  kids: IKidStore;
  mode: IAppMode;
  ibis: IIbisSessions;
  jobs: IJobs;
  location: IDataFolderLocation;
  events: IEventLog;
  clock: IClock;
};
