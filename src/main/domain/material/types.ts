import type { AgentId } from '../agents/types.ts';
import type { Reading, Task } from '../content/types.ts';
import type { SubjectId } from '../kids/types.ts';
import type { LanguageProfile, LanguageTag } from '../languages/types.ts';
import type { JobLesson, JobReference } from '../lessons/types.ts';
import type { Diagnosis } from '../practice/types.ts';
import type { KidScene, ParamValues } from '../representations/types.ts';
import type { JobActions } from './jobActions.ts';

export type MaterialFile = {
  id: string;
  source: MaterialSource;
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
  homework?: true;
};

export type MaterialTree = {
  subject: string;
  topics: {
    topic: string;
    entries: {
      id: string;
      source: MaterialSource;
      title: string;
      created: string;
      status: JobStatus;
      words: number;
      tasks: number;
      topics: string[];
      goal?: string;
      solveRate: number | null;
      homework?: true;
    }[];
  }[];
}[];

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type MaterialResult = {
  summary: string;
  kind: 'textbook' | 'worksheet' | 'exercises';
  words: { question: string; answer: string; questionLang?: LanguageTag; answerLang?: LanguageTag; file?: string }[];
  tasks: Omit<Task, 'id' | 'subject'>[];
  stumblingBlocks: string[];
  goals: string[];
  files?: MaterialFileNote[];
  refused?: number;
  repeated?: number;
  mistakes?: SheetMistake[];
  templates?: NewTemplate[];
  revised?: { values?: ParamValues };
  languages?: LanguageProfile[];
};

export type NewTemplate = { id: string; version: number; name: string; original?: string };

export type Revision = { taskId: string; templateId?: string; version?: number; photo?: string; files?: string[] };

export type SheetMistake = Diagnosis & { question: string; given: string; file?: string };

export type MaterialFileNote = { file: string; problem?: string };

export type HomeworkTask = {
  n: string;
  question: string;
  reading: Reading;
  readingNote?: string;
  work?: string;
  file?: string;
};

export type HomeworkReading = { tasks: HomeworkTask[]; files?: MaterialFileNote[] };

export type JobHomework = { ask?: string; reading?: HomeworkReading };

export type JobKind =
  | 'material'
  | 'exercises'
  | 'worksheet-check'
  | 'source-search'
  | 'source'
  | 'representation'
  | 'lesson'
  | 'reference'
  | 'photo-reading';

export type MaterialSource = 'file' | 'text' | 'web';

export type WebFind = {
  url: string;
  title: string;
  sender: string;
  reason: string;
  useFor: string;
  summary: string;
  quotes: string[];
  kidMayOpen: boolean;
};

export type SourceSearch = { gap: string; url?: string };

export type FindView = Omit<WebFind, 'url'> & { url?: string };

export type JobStep = 'starting' | 'reading' | 'checkingMath' | 'drawing' | 'writing' | 'checking';

export type FileState = 'waiting' | 'reading' | 'read' | 'problem';

export type JobFileProgress = { file: string; state: FileState; reason?: string };

export type StepTime = { step: JobStep; ms: number };

export type JobAgent = { agent?: AgentId; insteadOf?: AgentId };

export type JobRun = JobAgent & {
  startedAt: string;
  step: JobStep;
  stepStartedAt: string;
  pages: number;
  files: JobFileProgress[];
  steps: StepTime[];
  resumed?: { step: JobStep; file?: number };
};

export type JobOutcome = 'read' | 'checked' | 'failed' | 'cancelled';

export type JobTiming = JobAgent & {
  kind: JobKind;
  pages: number;
  files: number;
  totalMs: number;
  steps: StepTime[];
  outcome: JobOutcome;
  attempts: number;
  finishedAt: string;
};

export type InboxJob = Omit<Job, 'find'> & {
  find?: FindView;
  newSubject: string;
  actions: JobActions;
  progress?: JobProgressView;
  files?: BatchFileView[];
  unchecked?: number[];
  templates?: TemplateView[];
  newLanguages?: LanguageProfile[];
};

export type TemplateView = { id: string; version: number; name: string; original?: string; replica?: KidScene };

export type StepState = 'done' | 'running' | 'next';

export type JobProgressView = JobAgent & {
  step: JobStep;
  steps: { step: JobStep; state: StepState }[];
  file?: number;
  files: number;
  pages: number;
  startedAt: string;
  resumed?: { step: JobStep; file?: number };
  expected: { lowMs: number; highMs: number };
  slowAfterMs: number;
};

export type BatchFileView = { file: string; state?: FileState; reason?: string; words: number; tasks: number };

export type TimingSuggestion =
  'parallelPages' | 'mathOnlyWhereNeeded' | 'fasterModelOrShorterPrompt' | 'collectMoreData';

export type JobTimingReport = {
  count: number;
  noData: number;
  perKind: { kind: JobKind; count: number; medianMs: number; medianPerPageMs: number }[];
  stepShares: { step: JobStep; share: number }[];
  suggestions: TimingSuggestion[];
};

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
  kind?: JobKind;
  worksheetId?: string;
  revision?: Revision;
  attempts?: number;
  file: string;
  subjectId: SubjectId;
  subject: string;
  title: string;
  status: JobStatus;
  created: string;
  result?: MaterialResult;
  error?: string;
  run?: JobRun;
  timing?: JobTiming;
  find?: WebFind;
  search?: SourceSearch;
  found?: number;
  lesson?: JobLesson;
  reference?: JobReference;
  homework?: JobHomework;
  homeworkJobId?: string;
};
