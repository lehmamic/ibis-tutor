// inputs.ts – What the window sends to the main process besides plain ids and texts.
import type { TopicLevel } from '../views/goals.ts';
import type { Profile, SubjectId } from '../views/kids.ts';

// Where new material goes when it is uploaded from a subject or topic page: Ibis keeps this subject (and topic)
// instead of finding one itself. Checked by the engine room (infrastructure/jobs/JobRunner.ts, startMaterial).
export type MaterialContext = { subjectId?: string; topicId?: string };

// A correction of material: a subject or topic by id (an existing one) or by name (an existing one with that
// name, else a new one), tags, the goal.
export type MaterialChange = {
  subject?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
  topics?: string[];
  goalId?: string;
};

export type IbisFormAnswer =
  | { kind: 'days'; days: Record<string, number> }
  | { kind: 'topics'; goalId: string; levels: Record<string, TopicLevel> };

export const IBIS_PAGES = ['today', 'plan', 'practice', 'material', 'subjects'] as const;

export type IbisPage = (typeof IBIS_PAGES)[number];

// How a practice with Ibis is started (window.ibis.practiceStart, the tool start_practice). wholeSubject: the kid
// chose the whole subject this once, because the step's scope has nothing yet (shared/topics.ts, practiceScope).
// goalId: practise a learning goal (its topics mixed, the whole subject when it has none), from the practice page.
export type PracticeStart = {
  subjectId?: string;
  stepId?: string;
  topicId?: string;
  goalId?: string;
  mode?: 'learn' | 'test';
  wholeSubject?: boolean;
};

export type TutorAction =
  { type: 'answer'; text: string } | { type: 'help' } | { type: 'message'; text: string } | { type: 'stop' };

export type NewKid = {
  nickname: string;
  avatar: string;
  age: number;
  grade: string;
  goal: string;
  maxMinutes: number;
  subjects: SubjectId[];
};

export type KidChanges = Partial<
  Pick<Profile, 'nickname' | 'avatar' | 'age' | 'grade' | 'goal' | 'maxMinutes' | 'freeDays'>
>;
