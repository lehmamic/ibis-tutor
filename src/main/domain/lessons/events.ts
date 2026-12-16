import type { DomainEvent } from '../DomainEvent.ts';
import type { LessonApprover } from './types.ts';

export interface LessonReady extends DomainEvent {
  type: 'LessonReady';
  lessonId: string;
  topicId: string;
  title: string;
  by: LessonApprover;
}

export interface LessonWithdrawn extends DomainEvent {
  type: 'LessonWithdrawn';
  lessonId: string;
  topicId: string;
  title: string;
}

export interface LessonAnswered extends DomainEvent {
  type: 'LessonAnswered';
  lessonId: string;
  topicId: string;
  block: number;
  correct: boolean;
}

export interface LessonFinished extends DomainEvent {
  type: 'LessonFinished';
  lessonId: string;
  topicId: string;
  title: string;
}

export interface ReferenceUpdated extends DomainEvent {
  type: 'ReferenceUpdated';
  referenceId: string;
  topicId: string;
  title: string;
  version: number;
  by: LessonApprover;
}

export interface ReferenceWithdrawn extends DomainEvent {
  type: 'ReferenceWithdrawn';
  referenceId: string;
  topicId: string;
  title: string;
}

export type LessonEvent =
  LessonReady | LessonWithdrawn | LessonAnswered | LessonFinished | ReferenceUpdated | ReferenceWithdrawn;
