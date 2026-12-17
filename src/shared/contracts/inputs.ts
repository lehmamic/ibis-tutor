import type { NewOwnAvatar, Profile, SubjectId } from '../views/kids.ts';
import type { SelfRatingLevel } from '../views/topics.ts';

export type MaterialContext = { subjectId?: string; topicId?: string };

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
  | { kind: 'topics'; levels: Record<string, SelfRatingLevel> }
  | { kind: 'mission'; choice: 'yes' | 'later' };

export const MAX_GOAL_TOPICS = 10;

export const IBIS_PAGES = [
  'today',
  'plan',
  'practice',
  'material',
  'subjects',
  'subject',
  'topic',
  'glossary',
  'reference',
] as const;

export type IbisPage = (typeof IBIS_PAGES)[number];

export type IbisTarget = IbisPage | 'lesson';

export const GLOSSARY_FOCUS = 'glossary';

export type IbisPageTarget = { subjectId: string; topicId?: string };

export type PracticeStart = {
  subjectId?: string;
  stepId?: string;
  topicId?: string;
  goalId?: string;
  mode?: 'learn' | 'test';
  wholeSubject?: boolean;
};

export type TutorAction =
  | { type: 'answer'; text: string; shownId?: string }
  | { type: 'help' }
  | { type: 'message'; text: string }
  | { type: 'next' }
  | { type: 'stop' };

export type NewKid = {
  nickname: string;
  avatar: string;
  age: number;
  grade: string;
  about: string;
  maxMinutes: number;
  subjects: SubjectId[];
  avatars?: NewOwnAvatar[];
};

export type KidChanges = Partial<
  Pick<Profile, 'nickname' | 'avatar' | 'age' | 'grade' | 'about' | 'maxMinutes' | 'freeDays'>
>;

export type RendererErrorKind = 'error' | 'unhandledrejection' | 'render';

export type RendererErrorReport = { kind: RendererErrorKind; name: string; message: string; stack?: string };
