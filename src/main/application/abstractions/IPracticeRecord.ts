// IPracticeRecord.ts – What a practice reads and writes besides the profile: the subjects (level), the approved tasks
// and words, the flashcard boxes, and the session files. Written at once, under the content lock.
import type { Cards } from "../../domain/progress/flashcards.ts";
import type { PracticeSession, PracticeTask } from "../../domain/practice/types.ts";

export type PracticeSubject = { id: string; name: string; level: number };
export type PracticeWord = { id: string; subject: string; question: string; answer: string; topicId?: string };
export type PracticeContent = { subjects: PracticeSubject[]; tasks: (PracticeTask & { topicId?: string })[]; words: PracticeWord[]; cards: Cards };

export interface IPracticeRecord {
  read(kidId: string): Promise<PracticeContent>;
  // One file per session; returns its name.
  saveSession(kidId: string, session: PracticeSession): Promise<string>;
  writeCards(kidId: string, cards: Cards): Promise<void>;
  writeLevel(kidId: string, subjectId: string, level: number): Promise<void>;
}
