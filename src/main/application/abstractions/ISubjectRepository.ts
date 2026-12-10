// ISubjectRepository.ts – The subjects of a kid, as one SubjectList (subjects.json). The only way subjects.json is
// written.
import type { Subject } from '../../domain/kids/types.ts';
import type { SubjectList } from '../../domain/subjects/SubjectList.ts';
import type { ISubjectCatalog } from './ISubjectCatalog.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ISubjectRepository extends IUnitOfWorkParticipant, ISubjectCatalog {
  // For a command, inside its unit of work: the same list every time, saved when the command succeeds.
  load(kidId: string): Promise<SubjectList>;
  // For a query: a fresh copy, never saved.
  read(kidId: string): Promise<SubjectList>;
  // The first subjects of a new kid (it has no unit of work yet). Writes nothing when the kid has subjects already.
  create(kidId: string, subjects: Subject[]): Promise<void>;
}
