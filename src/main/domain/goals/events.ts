// events.ts – What happens to goals and the plan. The event log turns each into one English sentence for Ibis.
import type { DomainEvent } from '../DomainEvent.ts';

export type NamedTopic = { id: string; name: string };

export interface GoalAdded extends DomainEvent {
  type: 'GoalAdded';
  goalId: string;
  title: string;
  date?: string;
  newTopics: NamedTopic[];
  steps: number;
}

export type GoalFacts = { title: string; date?: string; topicIds: string[] };

export interface GoalChanged extends DomainEvent {
  type: 'GoalChanged';
  goalId: string;
  before: GoalFacts;
  after: GoalFacts;
  newTopics: NamedTopic[];
  removedSteps: number;
}

export interface GoalRemoved extends DomainEvent {
  type: 'GoalRemoved';
  goalId: string;
  title: string;
}

export interface PlanWritten extends DomainEvent {
  type: 'PlanWritten';
  goalId: string;
  title: string;
  steps: number;
}

export type StepChange = 'ticked off' | 'skipped' | 'moved' | 'changed';

export interface PlanStepChanged extends DomainEvent {
  type: 'PlanStepChanged';
  stepId: string;
  title: string;
  change: StepChange;
  date?: string;
}

// Raised by the app at start, for an exam that had no goal yet.
export interface ExamPlannedByRule extends DomainEvent {
  type: 'ExamPlannedByRule';
  goalId: string;
  title: string;
  date: string;
}

export interface HomeworkAdded extends DomainEvent {
  type: 'HomeworkAdded';
  appointmentId: string;
  title: string;
  date: string;
}

export interface AppointmentDeleted extends DomainEvent {
  type: 'AppointmentDeleted';
  appointmentId: string;
  kind: 'exam' | 'homework';
  title: string;
  date: string;
}

export type GoalEvent =
  | GoalAdded
  | GoalChanged
  | GoalRemoved
  | PlanWritten
  | PlanStepChanged
  | ExamPlannedByRule
  | HomeworkAdded
  | AppointmentDeleted;
