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
};

export type Subject = {
  id: SubjectId;
  name: string;
  color: string;
  book: string;
  level: number;
  stumblingBlocks: string[];
  material: number;
  fromMaterial?: boolean;
  levelSession?: string;
};

export type Cards = Record<string, { box: number; last: string | null; session?: string }>;

export type SessionTask = {
  topic: string;
  level: number;
  correct: boolean;
  attempts: number;
  tag?: string;
  wordId?: string;
  taskId?: string;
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
  goalId?: string;
  stepId?: string;
  worksheetId?: string;
  topicId?: string;
};

export type SessionView = Session & { band: 'good' | 'ok' | 'weak' | null };

export type RecentSessionsView = { sessions: SessionView[]; rate: number | null };
