import type { Appointment, Goal, PlanStep } from './goals.ts';
import type { ScopeUse } from './practiceScopes.ts';

export type StepActionsView = {
  open: boolean;
  onPaper: boolean;
  canPrint: boolean;
  withIbisOrAlone: boolean;
  onlyWithIbis: boolean;
  ways: ScopeUse[];
};

export type PlanStepView = PlanStep & { late: boolean; actions: StepActionsView };

export type NextExamView = { goalId: string; title: string; date: string; inDays: number };

export type PlanGoalView = Goal & { progress: { done: number; total: number }; inDays?: number; limitOpen: boolean };

export type PlanDayView = {
  date: string;
  steps: PlanStepView[];
  minutes: number;
  limit?: number;
  examGoalIds: string[];
  homework: Appointment[];
};

export type TodayView = {
  date: string;
  steps: PlanStepView[];
  late: PlanStepView[];
  next: PlanStepView[];
  openMinutes: number;
};

export type PlanView = {
  steps: PlanStepView[];
  goals: PlanGoalView[];
  appointments: Appointment[];
  homework: Appointment[];
  nextExams: Record<string, NextExamView>;
  freeSteps: PlanStepView[];
  today: TodayView;
  week: PlanDayView[];
  calendar: PlanDayView[];
  level: number;
  rest: number;
  levelStars: number;
};

export type ReadinessTopicView = {
  topicId: string;
  topic: string;
  total: number;
  practised: number;
  secure: number;
  due: number;
  dueSecure: number;
  blocks: number;
  recent: { right: number; total: number };
  selfRating: { level: 'known' | 'unsure' | 'new'; fits?: boolean } | null;
};

export type ReadinessView = {
  total: number;
  practised: number;
  secure: number;
  inProgress: number;
  neverPractised: number;
  due: number;
  dueSecure: number;
  blocks: number;
  practiceTest: { right: number; total: number; date: string } | null;
  finalPassMinutes: number;
  enough: boolean;
  missing: ('practise' | 'blocks' | 'practiceTest' | 'secure')[];
  topics: ReadinessTopicView[];
};
