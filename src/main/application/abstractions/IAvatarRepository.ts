import type { AvatarCollection } from '../../domain/kids/AvatarCollection.ts';
import type { OwnAvatar } from '../../domain/kids/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IAvatarRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<AvatarCollection>;
  read(kidId: string): Promise<AvatarCollection>;
  create(kidId: string, avatars: OwnAvatar[]): Promise<void>;
}
