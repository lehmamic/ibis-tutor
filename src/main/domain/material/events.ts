// events.ts – What happens to material: what the kid does by hand, what Claude read (the app), and the decision
// about a job (raised by the job, MaterialJob).
import type { DomainEvent } from '../DomainEvent.ts';

export interface MaterialCorrected extends DomainEvent {
  type: 'MaterialCorrected';
  materialId: string;
  jobId: string;
  subject: string | null;
  // undefined: the topic is made on approval.
  topicId?: string;
}

export interface ExercisesRequested extends DomainEvent {
  type: 'ExercisesRequested';
  topicId?: string;
  jobId: string;
}

// The parents (in the adults mode: the learner) approved material: its tasks and words can be practised now.
export interface MaterialApproved extends DomainEvent {
  type: 'MaterialApproved';
  title: string;
  subject: string;
  tasks: number;
  words: number;
  by: 'parents' | 'learner';
}

// Material was made for a goal whose topics do not include the material's topic: Ibis asks the kid.
export interface MaterialNotForGoal extends DomainEvent {
  type: 'MaterialNotForGoal';
  goalId: string;
  topicId: string;
  topicName: string;
  title: string;
}

// Claude read material that now waits: for the parents, or (adults) to be taken over later.
export interface MaterialRead extends DomainEvent {
  type: 'MaterialRead';
  title: string;
  subject: string;
  topics: string[];
  tasks: number;
  adults: boolean;
}

// A new or retried job is on disk with status "running": Claude starts on it once the command is saved
// (application/jobs/eventHandlers/StartQueuedJob.ts). For the app only, never for Ibis. news: the area of the window
// that loads again when the job is done.
export interface JobQueued extends DomainEvent {
  type: 'JobQueued';
  jobId: string;
  news: JobNews;
}

export type JobNews = 'inbox' | 'plan' | 'worksheets';

// Events the app raises for itself: they never reach Ibis (no sentence in eventText).
export const INTERNAL_EVENTS: readonly string[] = ['JobQueued'];

export type MaterialEvent =
  MaterialCorrected | ExercisesRequested | MaterialApproved | MaterialNotForGoal | MaterialRead;
