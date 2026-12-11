import type { DomainEvent } from '../DomainEvent.ts';

export type NamedTopic = { id: string; name: string };

export interface GoalAdded extends DomainEvent {
  type: 'GoalAdded';
  goalId: string;
  title: string;
  date?: string;
  newTopics: NamedTopic[];
  steps: number;
  aim?: string;
  limit?: LimitFacts;
}

export type LimitFacts = { text: string; open: boolean };

export type GoalFacts = { title: string; date?: string; topicIds: string[]; aim?: string; limit?: LimitFacts };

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
