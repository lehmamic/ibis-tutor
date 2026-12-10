import type { DayTimes } from '../../domain/goals/DayTimes.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IDayTimesRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<DayTimes>;
  read(kidId: string): Promise<DayTimes>;
}
