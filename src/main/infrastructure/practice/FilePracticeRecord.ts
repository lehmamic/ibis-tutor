import type { IPracticeRecord, PracticeContent } from '../../application/abstractions/IPracticeRecord.ts';
import type { Session } from '../../domain/kids/types.ts';
import type { PracticeSession } from '../../domain/practice/types.ts';
import type { Cards } from '../../domain/progress/flashcards.ts';
import { readKidFile, recentSessions, saveSession, writeKidFile } from '../persistence/storage.ts';

// Why no lock here: the callers hold the content lock.
export class FilePracticeRecord implements IPracticeRecord {
  async read(kidId: string): Promise<PracticeContent> {
    const [subjects, tasks, words, cards] = await Promise.all([
      readKidFile(kidId, 'subjects.json', []),
      readKidFile(kidId, 'tasks.json', []),
      readKidFile(kidId, 'words.json', []),
      readKidFile(kidId, 'flashcards.json', {}),
    ]);
    return { subjects, tasks, words, cards };
  }

  recentSessions(kidId: string, count: number): Promise<Session[]> {
    return recentSessions(kidId, count);
  }

  saveSession(kidId: string, session: PracticeSession): Promise<string> {
    return saveSession(kidId, session);
  }

  writeCards(kidId: string, cards: Cards): Promise<void> {
    return writeKidFile(kidId, 'flashcards.json', cards);
  }
}
