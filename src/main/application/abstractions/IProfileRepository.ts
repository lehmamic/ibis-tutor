import type { KidProfile } from '../../domain/kids/KidProfile.ts';
import type { Profile } from '../../domain/kids/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IProfileRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<KidProfile>;
  read(kidId: string): Promise<KidProfile>;
  create(profile: Profile): Promise<void>;
}
