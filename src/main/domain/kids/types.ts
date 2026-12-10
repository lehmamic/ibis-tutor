// types.ts – The saved shape of a kid's profile, subjects and practice sessions (profile.json, subjects.json, sessions/).
export type SubjectId = string;

export type Profile = {
  id: string;
  nickname: string;
  avatar: string;
  age: number;
  grade: string;
  goal: string;
  maxMinutes: number;
  freeDays: number[]; // 0 = Sunday … 6 = Saturday
  stars: number;
  streak: number;
  lastDay: string | null;
  badges: string[];
  created: string;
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
};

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
