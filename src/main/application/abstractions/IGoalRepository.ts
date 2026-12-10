import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IGoalRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<GoalBook>;
  read(kidId: string): Promise<GoalBook>;
}
