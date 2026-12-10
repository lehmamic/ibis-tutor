import type { Session } from '../../domain/kids/types.ts';
import type { PracticeSession, PracticeTask } from '../../domain/practice/types.ts';
import type { Cards } from '../../domain/progress/flashcards.ts';

export type PracticeSubject = { id: string; name: string; level: number };
export type PracticeWord = { id: string; subject: string; question: string; answer: string; topicId?: string };
export type PracticeContent = {
  subjects: PracticeSubject[];
  tasks: (PracticeTask & { topicId?: string })[];
  words: PracticeWord[];
  cards: Cards;
};

export interface IPracticeRecord {
  read(kidId: string): Promise<PracticeContent>;
  recentSessions(kidId: string, count: number): Promise<Session[]>;
  saveSession(kidId: string, session: PracticeSession): Promise<string>;
  writeCards(kidId: string, cards: Cards): Promise<void>;
}
