import type { Task } from './content.ts';
import type { Diagnosis, SubjectId } from './kids.ts';

export type WorksheetItemResult = {
  n: number;
  read: string;
  correct: boolean | null;
  tag?: string;
  note?: string;
  work?: string;
  diagnosis?: Diagnosis;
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
  score?: WorksheetScore;
};
