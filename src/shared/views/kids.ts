// kids.ts – A kid's profile, subjects and practice sessions as the window shows them (profile.json, subjects.json, sessions/).

export type SubjectId = string;

export type Profile = {
  id: string;
  nickname: string;
  avatar: string; // emoji, photo (data:image/jpeg…) or drawing (data:image/svg+xml…)
  age: number;
  grade: string;
  goal: string;
  maxMinutes: number; // at most this many minutes of learning per day
  freeDays: number[]; // 0 = Sunday … 6 = Saturday
  stars: number;
  streak: number; // days in a row with practice
  lastDay: string | null;
  badges: string[];
  created: string;
};

export type Subject = {
  id: SubjectId;
  name: string;
  color: string;
  book: string;
  level: number; // difficulty 1–5, goes up when you get better
  stumblingBlocks: string[];
  material: number;
  fromMaterial?: boolean; // made for material without a fitting subject: removed again when it is empty after a correction
};

// Flashcards: for each word id, which box it is in and when it was practised last.
export type Cards = Record<string, { box: number; last: string | null }>;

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
  summary?: string; // written by Ibis (Claude) for the parents, only in "tutor" sessions
  goalId?: string; // the learning goal this session belongs to
  stepId?: string; // the plan step it ticked off
  worksheetId?: string; // for a checked worksheet
  topicId?: string; // practised only this topic (an id of a merged topic leads on through canonicalTopic)
};
