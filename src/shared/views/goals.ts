import type { SubjectId } from './kids.ts';

export type AppointmentType = 'exam' | 'homework';

export type Appointment = {
  id: string;
  type: AppointmentType;
  subject: SubjectId;
  title: string;
  date: string;
  minutes?: number;
};

export type Goal = {
  id: string;
  title: string;
  subject: SubjectId;
  kind: 'exam' | 'topic';
  appointmentId?: string;
  targetDate?: string;
  aim?: string;
  scope: GoalScope;
  status: 'active' | 'done' | 'dropped';
  created: string;
};

export type LimitKind = 'words' | 'tasks';

export type ScopeLimit = { text: string; kinds?: LimitKind[]; materialIds?: string[]; tags?: string[] };

export type GoalScope = { topicIds: string[]; limit?: ScopeLimit; listening?: boolean };

export type GoalScopeInput = { topicIds?: string[]; limit?: { text: string }; listening?: boolean };

export type DayTimes = Record<string, number>;

export type StepKind =
  'practice' | 'flashcards' | 'worksheet' | 'practiceTest' | 'review' | 'finalPass' | 'homework' | 'lesson';

export type PlanStep = {
  id: string;
  goalId?: string;
  subject: SubjectId;
  date: string;
  minutes: number;
  kind: StepKind;
  title: string;
  focus: string[];
  topicId?: string;
  lessonId?: string;
  status: 'open' | 'done' | 'skipped';
  medium?: 'paper' | 'screen';
  result?: { right: number; total: number; sessionFile?: string; worksheetId?: string };
  doneAt?: string;
};
