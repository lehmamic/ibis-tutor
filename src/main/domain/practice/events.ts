import type { DomainEvent } from '../DomainEvent.ts';

export interface PracticeFinished extends DomainEvent {
  type: 'PracticeFinished';
  right: number;
  total: number;
  mode: 'flashcards' | 'mixed';
  subjectName: string;
  covers: string;
}

export interface PracticeInterrupted extends DomainEvent {
  type: 'PracticeInterrupted';
  right: number;
  total: number;
  start: Record<string, unknown>;
}

export type PracticeEvent = PracticeFinished | PracticeInterrupted;
