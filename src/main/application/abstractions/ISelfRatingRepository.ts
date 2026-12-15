import type { SelfRatings } from '../../domain/topics/SelfRatings.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ISelfRatingRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<SelfRatings>;
  read(kidId: string): Promise<SelfRatings>;
}
