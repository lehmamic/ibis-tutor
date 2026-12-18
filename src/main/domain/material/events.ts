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
  topicId?: string;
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

export interface HomeworkRead extends DomainEvent {
  type: 'HomeworkRead';
  jobId: string;
  title: string;
  tasks: number;
  unsure: number;
  ask?: string;
}

export interface HomeworkApproved extends DomainEvent {
  type: 'HomeworkApproved';
  jobId: string;
  title: string;
  subject: string;
  topicId?: string;
  by: 'parents' | 'learner';
}

export interface JobQueued extends DomainEvent {
  type: 'JobQueued';
  jobId: string;
  news: JobNews;
}

export type JobNews = 'inbox' | 'plan' | 'worksheets';

export interface SourcesFound extends DomainEvent {
  type: 'SourcesFound';
  jobId: string;
  subject: string;
  topicId?: string;
  count: number;
  byParents: boolean;
}

export interface SourceApproved extends DomainEvent {
  type: 'SourceApproved';
  materialId: string;
  title: string;
  subject: string;
  topicId?: string;
  by: 'parents' | 'learner';
}

export interface SourceRejected extends DomainEvent {
  type: 'SourceRejected';
  subject: string;
  topicId?: string;
}

export type MaterialEvent =
  | MaterialCorrected
  | ExercisesRequested
  | MaterialApproved
  | MaterialNotForGoal
  | MaterialRead
  | HomeworkRead
  | HomeworkApproved
  | SourcesFound
  | SourceApproved
  | SourceRejected;
