import type { GoalScope } from '../topics/types.ts';

export type { GoalScope, LimitKind, ScopeLimit } from '../topics/types.ts';
export { LIMIT_KINDS } from '../topics/types.ts';

export type GoalKind = 'exam' | 'topic';
export type GoalStatus = 'active' | 'done' | 'dropped';
export const STEP_KINDS = [
  'practice',
  'flashcards',
  'worksheet',
  'practiceTest',
  'review',
  'finalPass',
  'homework',
  'lesson',
] as const;
export type StepKind = (typeof STEP_KINDS)[number];
export type StepStatus = 'open' | 'done' | 'skipped';
export type StepMedium = 'paper' | 'screen';
export type StepResult = { right: number; total: number; sessionFile?: string; worksheetId?: string };

export type GoalProps = {
  id: string;
  title: string;
  subject: string;
  kind: GoalKind;
  appointmentId?: string;
  targetDate?: string;
  aim?: string;
  scope: GoalScope;
  status: GoalStatus;
  created: string;
};

export type PlanStepProps = {
  id: string;
  goalId?: string;
  subject: string;
  date: string;
  minutes: number;
  kind: StepKind;
  title: string;
  focus: string[];
  topicId?: string;
  lessonId?: string;
  status: StepStatus;
  medium?: StepMedium;
  result?: StepResult;
  doneAt?: string;
};

export type AppointmentProps = {
  id: string;
  type: 'exam' | 'homework';
  subject: string;
  title: string;
  date: string;
  minutes?: number;
};

export const AIM_LENGTH = 160;
export const LIMIT_TEXT_LENGTH = 200;

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
