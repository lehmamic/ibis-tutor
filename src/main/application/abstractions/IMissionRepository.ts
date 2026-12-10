import type { MissionBook } from '../../domain/workspace/MissionBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IMissionRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<MissionBook>;
  read(kidId: string): Promise<MissionBook>;
}
