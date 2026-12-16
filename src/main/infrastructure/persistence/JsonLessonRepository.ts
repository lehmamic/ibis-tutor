import type { ILessonRepository } from '../../application/abstractions/ILessonRepository.ts';
import { LessonBook } from '../../domain/lessons/LessonBook.ts';
import type { LessonsFile } from '../../domain/lessons/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonLessonRepository
  extends OneFileSessions<'lessons', LessonsFile, LessonBook>
  implements ILessonRepository
{
  constructor() {
    super('lessons', LessonBook.restore);
  }

  protected readValue(kidId: string): Promise<LessonsFile> {
    return readKidFile(kidId, 'lessons.json', []);
  }

  protected writeValue(kidId: string, value: LessonsFile): Promise<void> {
    return writeKidFile(kidId, 'lessons.json', value);
  }
}
