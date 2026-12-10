// types.ts – The saved shape of goals, plan steps and appointments (goals.json, plan.json, appointments.json).
export type GoalKind = 'exam' | 'topic';
export type GoalStatus = 'active' | 'done' | 'dropped';
export type TopicLevel = 'known' | 'unsure' | 'new';
export type StepKind = 'practice' | 'flashcards' | 'worksheet' | 'practiceTest' | 'review' | 'homework';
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
  topics: string[];
  topicIds?: string[];
  topicLevels?: Record<string, TopicLevel>;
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

export const DATE = /^\d{4}-\d{2}-\d{2}$/;
