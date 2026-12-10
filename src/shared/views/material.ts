import type { Task } from './content.ts';
import type { SubjectId } from './kids.ts';

export type MaterialTree = {
  subject: string;
  topics: {
    topic: string;
    entries: {
      id: string;
      source: 'file' | 'text';
      title: string;
      created: string;
      status: JobStatus;
      words: number;
      tasks: number;
      topics: string[];
      goal?: string;
      solveRate: number | null;
    }[];
  }[];
}[];

// Why so few fields: subject, topic, goal, tags and status live in the job (inbox/<job>.json), one place per fact.
export type MaterialFile = {
  id: string;
  source: 'file' | 'text';
  files: string[];
  text?: string;
  jobId: string;
  created: string;
};

export type MaterialEntry = MaterialFile & {
  subject: SubjectId | null;
  topicId?: string;
  topics: string[];
  goalId?: string;
  status: JobStatus;
  words: number;
  tasks: number;
};

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type MaterialResult = {
  summary: string;
  kind: 'textbook' | 'worksheet' | 'exercises';
  words: { question: string; answer: string }[];
  tasks: Omit<Task, 'id' | 'subject'>[];
  stumblingBlocks: string[];
  goals: string[];
};

export type JobActionsView = {
  correct: boolean;
  decide: 'approve' | 'retry' | null;
  retry: boolean;
  withdrawFailed: boolean;
  waitsForParents: boolean;
  openForParents: boolean;
};

export type InboxJob = Job & { newSubject: string; actions: JobActionsView };

export type Job = {
  id: string;
  materialId?: string;
  text?: string;
  topics?: string[];
  goalId?: string;
  suggestedSubject?: string;
  topicId?: string;
  suggestedTopic?: string;
  chosen?: 'subject' | 'topic';
  // Why optional: jobs from older versions have no kind; then "file" decides.
  kind?: 'material' | 'exercises' | 'worksheet-check';
  worksheetId?: string;
  attempts?: number;
  // Why on every job: older material jobs kept their file here; newer ones keep their files in material.json.
  file: string;
  subjectId: SubjectId;
  subject: string;
  title: string;
  status: JobStatus;
  created: string;
  result?: MaterialResult;
  error?: string;
};
