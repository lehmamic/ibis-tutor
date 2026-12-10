import type { LearningRecordLog } from '../../domain/records/LearningRecordLog.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ILearningRecordRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<LearningRecordLog>;
  read(kidId: string): Promise<LearningRecordLog>;
}
