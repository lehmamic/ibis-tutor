import type { INoteRepository } from '../../application/abstractions/INoteRepository.ts';
import { NoteBook } from '../../domain/workspace/NoteBook.ts';
import type { Note } from '../../domain/workspace/types.ts';
import { OneFileSessions } from './OneFileSessions.ts';
import { readKidFile, writeKidFile } from './storage.ts';

export class JsonNoteRepository extends OneFileSessions<'notes', Note[], NoteBook> implements INoteRepository {
  constructor() {
    super('notes', NoteBook.restore);
  }

  protected readValue(kidId: string): Promise<Note[]> {
    return readKidFile(kidId, 'notes.json', []);
  }

  protected writeValue(kidId: string, value: Note[]): Promise<void> {
    return writeKidFile(kidId, 'notes.json', value);
  }
}
