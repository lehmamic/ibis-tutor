import type { Task } from './content.ts';
import type { Diagnosis, SubjectId } from './kids.ts';
import type { SheetFeedbackReason } from './workspace.ts';

export type WorksheetItemResult = {
  n: number;
  read: string;
  correct: boolean | null;
  tag?: string;
  note?: string;
  work?: string;
  diagnosis?: Diagnosis;
  missing?: true;
};

// Why the tasks are saved: a photo of the filled-in sheet is checked against exactly the printed tasks.
export type WorksheetRecord = {
  id: string;
  code: string;
  subject: SubjectId;
  goalId?: string;
  stepId?: string;
  title: string;
  focus?: string[];
  topicId?: string;
  test: boolean;
  tasks: Task[];
  created: string;
  status: 'created' | 'returned' | 'checked';
  scans?: string[];
  printedAt?: string;
  adding?: string[];
  check?: WorksheetItemResult[];
  diagnosed?: true;
  sessionFile?: string;
};

// Why apart from topicId: topicId is the topic the sheet was printed for; currentTopicId follows moved material.
export type WorksheetScore = { right: number; total: number; unsure: number };

export type WorksheetListItem = WorksheetRecord & {
  currentTopicId?: string;
  free: boolean;
  open: boolean;
  reading: boolean;
  missing: number[];
  score?: WorksheetScore;
};

export type SheetItemState = 'right' | 'wrong' | 'unsure' | 'missing';

export type WorksheetMistake = { text: string; step?: string; correction?: string };

export type SheetFeedbackChoice = { reason: SheetFeedbackReason; label: string };

export type SheetFeedbackView = SheetFeedbackChoice & {
  id: string;
  text: string;
  code: string;
  sheetId: string;
  n?: number;
  question?: string;
  photo?: true;
  topicId?: string;
  canChange: boolean;
  created: string;
};

export type SheetFeedbackGivenView = { feedback: SheetFeedbackView; revising: boolean };

export type SheetNextView = { mistakes: number; step?: { title: string; date: string } };

export type WorksheetResultItem = {
  n: number;
  question: string;
  read: string;
  state: SheetItemState;
  solution?: string;
  note?: string;
  mistake?: WorksheetMistake;
  schoolWay?: string;
  figure: boolean;
};

export type WorksheetPhoto = { page: number; picture?: string };

export type WorksheetResultView = {
  id: string;
  code: string;
  title: string;
  test: boolean;
  right: number;
  total: number;
  unsure: number[];
  missing: number[];
  sure: string[];
  practise: string[];
  items: WorksheetResultItem[];
  insight: 'pending' | 'ready' | 'none';
  blocks: string[];
  next: SheetNextView;
  feedback: SheetFeedbackView[];
  feedbackChoices: SheetFeedbackChoice[];
  photos: WorksheetPhoto[];
  canAddPhotos: boolean;
};
