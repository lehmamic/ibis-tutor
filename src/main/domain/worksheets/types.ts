import type { Task } from '../content/types.ts';
import type { SubjectId } from '../kids/types.ts';

export type WorksheetItemResult = { n: number; read: string; correct: boolean | null; tag?: string; note?: string };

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
  scan?: string;
  check?: WorksheetItemResult[];
  sessionFile?: string;
};
