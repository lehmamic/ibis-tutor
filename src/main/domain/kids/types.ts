import type { Direction, LanguageProfile } from '../languages/types.ts';
import type { AdultNote, Diagnosis } from '../practice/types.ts';
import type { RewardPart } from '../progress/rewards.ts';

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
  reward?: RewardPart[];
  securedTopicIds?: string[];
};

export type OwnAvatarSource = 'drawn' | 'photo' | 'builder';

export type OwnAvatar = {
  id: string;
  picture: string;
  name: string;
  source: OwnAvatarSource;
  created: string;
};
