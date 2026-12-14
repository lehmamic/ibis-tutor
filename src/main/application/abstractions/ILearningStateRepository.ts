import type { LearningStates } from '../../domain/methods/LearningStates.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ILearningStateRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<LearningStates>;
  read(kidId: string): Promise<LearningStates>;
}
