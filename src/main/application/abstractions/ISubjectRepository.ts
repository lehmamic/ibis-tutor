import type { Subject } from '../../domain/kids/types.ts';
import type { SubjectList } from '../../domain/subjects/SubjectList.ts';
import type { ISubjectCatalog } from './ISubjectCatalog.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ISubjectRepository extends IUnitOfWorkParticipant, ISubjectCatalog {
  load(kidId: string): Promise<SubjectList>;
  read(kidId: string): Promise<SubjectList>;
  current(kidId: string): Promise<SubjectList>;
  create(kidId: string, subjects: Subject[]): Promise<void>;
}
