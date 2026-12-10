import type { KidFileName, KidFiles } from '../../../shared/contracts/kidFiles.ts';
import type { Profile } from '../../domain/kids/types.ts';

export interface IKidStore {
  list(): Promise<Profile[]>;
  exists(kidId: string): Promise<boolean>;
  remove(kidId: string): Promise<void>;
  read<N extends KidFileName>(kidId: string, name: N, fallback: KidFiles[N]): Promise<KidFiles[N]>;
}
