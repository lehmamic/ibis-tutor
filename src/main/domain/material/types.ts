import type { Task } from '../content/types.ts';
import type { SubjectId } from '../kids/types.ts';
import type { JobActions } from './jobActions.ts';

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

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type MaterialResult = {
  summary: string;
  kind: 'textbook' | 'worksheet' | 'exercises';
  words: { question: string; answer: string }[];
  tasks: Omit<Task, 'id' | 'subject'>[];
  stumblingBlocks: string[];
  goals: string[];
};

export type InboxJob = Job & { newSubject: string; actions: JobActions };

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
  kind?: 'material' | 'exercises' | 'worksheet-check';
  worksheetId?: string;
  attempts?: number;
  file: string;
  subjectId: SubjectId;
  subject: string;
  title: string;
  status: JobStatus;
  created: string;
  result?: MaterialResult;
  error?: string;
};
