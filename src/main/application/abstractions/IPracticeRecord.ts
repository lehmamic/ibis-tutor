import type { Session } from '../../domain/kids/types.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import type { PracticeTask } from '../../domain/practice/types.ts';

export type PracticeSubject = { id: string; name: string };
export type PracticeWord = { id: string; subject: string; question: string; answer: string; topicId?: string };
export type PracticeContent = {
  subjects: PracticeSubject[];
  tasks: (PracticeTask & { topicId?: string })[];
  words: PracticeWord[];
  states: ItemStates;
};

export interface IPracticeRecord {
  read(kidId: string): Promise<PracticeContent>;
  recentSessions(kidId: string, count: number): Promise<Session[]>;
}
