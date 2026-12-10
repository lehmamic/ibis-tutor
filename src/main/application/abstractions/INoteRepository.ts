import type { NoteBook } from '../../domain/workspace/NoteBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface INoteRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<NoteBook>;
  read(kidId: string): Promise<NoteBook>;
}
