import type { ReferenceBook } from '../../domain/lessons/ReferenceBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IReferenceRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<ReferenceBook>;
  read(kidId: string): Promise<ReferenceBook>;
  current(kidId: string): Promise<ReferenceBook>;
}
