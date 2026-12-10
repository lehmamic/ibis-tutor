import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';
import type { Profile, Session } from '../../domain/kids/types.ts';

export interface IKidStore {
  list(): Promise<Profile[]>;
  exists(kidId: string): Promise<boolean>;
  create(profile: Profile): Promise<void>;
  remove(kidId: string): Promise<void>;
  read<N extends KidFileName>(kidId: string, name: N, fallback: KidFiles[N]): Promise<KidFiles[N]>;
  recentSessions(kidId: string): Promise<Session[]>;
}
