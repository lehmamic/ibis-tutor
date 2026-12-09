// IKidStore.ts – The kids' folders: the list, a new kid with its first files, a kid moved to deleted/, and the files
// the window may read (window.ibis.read).
import type { KidFileName, KidFiles } from "../../../shared/contracts/kidFiles.ts";
import type { Profile, Session, Subject } from "../../domain/kids/types.ts";

export interface IKidStore {
  list(): Promise<Profile[]>;
  exists(kidId: string): Promise<boolean>;
  create(profile: Profile, subjects: Subject[]): Promise<void>;
  remove(kidId: string): Promise<void>;
  read<N extends KidFileName>(kidId: string, name: N, fallback: KidFiles[N]): Promise<KidFiles[N]>;
  recentSessions(kidId: string): Promise<Session[]>;
}
