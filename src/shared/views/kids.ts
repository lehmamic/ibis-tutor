import type { Direction, LanguageProfile } from './languages.ts';

export type SubjectId = string;

export type Profile = {
  id: string;
  nickname: string;
  avatar: string;
  age: number;
  grade: string;
  about: string;
  maxMinutes: number;
  freeDays: number[];
  stars: number;
  streak: number;
  lastDay: string | null;
  badges: string[];
  created: string;
  countedSessions?: string[];
  levelFloor?: number;
  levelFloorStars?: number;
  overcomeBlocks?: string[];
  securedTopics?: string[];
};

export type OwnAvatarSource = 'drawn' | 'photo' | 'builder';

export type OwnAvatar = {
  id: string;
  picture: string;
  name: string;
  source: OwnAvatarSource;
  created: string;
};

export type NewOwnAvatar = Pick<OwnAvatar, 'picture' | 'name' | 'source'>;

export type Subject = {
  id: SubjectId;
  name: string;
  color: string;
  book: string;
  material: number;
  fromMaterial?: boolean;
  languages?: LanguageProfile[];
  listening?: boolean;
};

export type ItemState = {
  box: number;
  streak: number;
  last: string | null;
  counted?: string;
  missed?: true;
  session?: string;
};

export type ItemStates = Record<string, ItemState>;

export type MathLabel =
  | 'placeValue'
  | 'regrouping'
  | 'counting'
  | 'operation'
  | 'unequalParts'
  | 'units'
  | 'division'
  | 'wordProblem'
  | 'facts'
  | 'rounding'
  | 'misread'
  | 'other';

export type Diagnosis = { label: MathLabel; step: string; correction?: string; kidText?: string };

export type AdultNote = { misconception?: string; picture?: string; question?: string };

export type SessionTask = {
  topic: string;
  level: number;
  correct: boolean;
  attempts: number;
  tag?: string;
  wordId?: string;
  direction?: Direction;
  taskId?: string;
  n?: number;
  diagnosis?: Diagnosis;
};

export type Session = {
  subject: SubjectId;
  mode: 'mixed' | 'flashcards' | 'practiceTest' | 'tutor' | 'worksheet';
  date: string;
  total: number;
  correct: number;
  stars: number;
  tasks: SessionTask[];
  summary?: string;
  adultNote?: AdultNote;
  goalId?: string;
  stepId?: string;
  worksheetId?: string;
  topicId?: string;
};

export type SessionView = Session & { band: 'good' | 'ok' | 'weak' | null };

export type RecentSessionsView = { sessions: SessionView[]; rate: number | null };
