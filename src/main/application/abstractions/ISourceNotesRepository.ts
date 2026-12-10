import type { SourceNotes } from '../../domain/workspace/SourceNotes.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ISourceNotesRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<SourceNotes>;
  read(kidId: string): Promise<SourceNotes>;
}
