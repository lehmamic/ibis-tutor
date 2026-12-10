// KidDeps.ts – What the kid use cases need from outside: the kids' folders, the profiles, the mode, Ibis (stopped for a deleted
// kid), Claude (an avatar), the clock.
import type { IAppMode } from "../abstractions/IAppMode.ts";
import type { IClock } from "../abstractions/IClock.ts";
import type { IDataFolderLocation } from "../abstractions/IDataFolderLocation.ts";
import type { IIbisSessions } from "../abstractions/IIbisSessions.ts";
import type { IJobs } from "../abstractions/IJobs.ts";
import type { IKidStore } from "../abstractions/IKidStore.ts";
import type { ISubjectRepository } from "../abstractions/ISubjectRepository.ts";
import type { IProfileRepository } from "../abstractions/IProfileRepository.ts";

export type KidDeps = {
  kids: IKidStore;
  profiles: IProfileRepository;
  subjects: ISubjectRepository;
  mode: IAppMode;
  ibis: IIbisSessions;
  jobs: IJobs;
  location: IDataFolderLocation;
  clock: IClock;
};
