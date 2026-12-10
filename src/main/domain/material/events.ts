import type { DomainEvent } from '../DomainEvent.ts';

export interface MaterialCorrected extends DomainEvent {
  type: 'MaterialCorrected';
  materialId: string;
  jobId: string;
  subject: string | null;
  topicId?: string;
}

export interface ExercisesRequested extends DomainEvent {
  type: 'ExercisesRequested';
  topicId?: string;
  jobId: string;
}

export interface MaterialApproved extends DomainEvent {
  type: 'MaterialApproved';
  title: string;
  subject: string;
  tasks: number;
  words: number;
  by: 'parents' | 'learner';
}

export interface MaterialNotForGoal extends DomainEvent {
  type: 'MaterialNotForGoal';
  goalId: string;
  topicId: string;
  topicName: string;
  title: string;
}

export interface MaterialRead extends DomainEvent {
  type: 'MaterialRead';
  title: string;
  subject: string;
  topics: string[];
  tasks: number;
  adults: boolean;
}

export interface JobQueued extends DomainEvent {
  type: 'JobQueued';
  jobId: string;
  news: JobNews;
}

export type JobNews = 'inbox' | 'plan' | 'worksheets';

export const INTERNAL_EVENTS: readonly string[] = ['JobQueued'];

export type MaterialEvent =
  MaterialCorrected | ExercisesRequested | MaterialApproved | MaterialNotForGoal | MaterialRead;
