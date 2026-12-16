import type { LessonBook } from '../../domain/lessons/LessonBook.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface ILessonRepository extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<LessonBook>;
  read(kidId: string): Promise<LessonBook>;
  current(kidId: string): Promise<LessonBook>;
}
