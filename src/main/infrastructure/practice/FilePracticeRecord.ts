// FilePracticeRecord.ts – What a practice reads and writes in the kid's folder besides the profile: subjects.json,
// tasks.json, words.json, flashcards.json and the session files. The callers hold the content lock.
import { readKidFile, saveSession, writeKidFile } from "../persistence/storage.ts";
import type { IPracticeRecord, PracticeContent } from "../../application/abstractions/IPracticeRecord.ts";
import type { PracticeSession } from "../../domain/practice/types.ts";
import type { Cards } from "../../domain/progress/flashcards.ts";

export class FilePracticeRecord implements IPracticeRecord {
  async read(kidId: string): Promise<PracticeContent> {
    const [subjects, tasks, words, cards] = await Promise.all([
      readKidFile(kidId, "subjects.json", []),
      readKidFile(kidId, "tasks.json", []),
      readKidFile(kidId, "words.json", []),
      readKidFile(kidId, "flashcards.json", {}),
    ]);
    return { subjects, tasks, words, cards };
  }

  saveSession(kidId: string, session: PracticeSession): Promise<string> {
    return saveSession(kidId, session);
  }

  writeCards(kidId: string, cards: Cards): Promise<void> {
    return writeKidFile(kidId, "flashcards.json", cards);
  }

  async writeLevel(kidId: string, subjectId: string, level: number): Promise<void> {
    const subjects = await readKidFile(kidId, "subjects.json", []);
    const subject = subjects.find((s) => s.id === subjectId);
    if (!subject || subject.level === level) return;
    subject.level = level;
    await writeKidFile(kidId, "subjects.json", subjects);
  }
}
