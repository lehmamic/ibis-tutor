import type { Reading, Task } from './content.ts';
import type { Diagnosis, SubjectId } from './kids.ts';
import type { LanguageProfile, LanguageTag } from './languages.ts';
import type { LessonDraft, ReferenceDraft } from './lessons.ts';
import type { KidScene, ParamValues } from './representations.ts';
import type { AgentId } from './setup.ts';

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

// Why so few fields: subject, topic, goal, tags and status live in the job (inbox/<job>.json), one place per fact.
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

export type JobStatus = 'running' | 'waiting' | 'approved' | 'rejected' | 'failed';

export type MaterialResult = {
  summary: string;
  kind: 'textbook' | 'worksheet' | 'exercises';
  words: { question: string; answer: string; questionLang?: LanguageTag; answerLang?: LanguageTag; file?: string }[];
  languages?: LanguageProfile[];
  tasks: Omit<Task, 'id' | 'subject'>[];
  stumblingBlocks: string[];
  goals: string[];
  files?: MaterialFileNote[];
  refused?: number;
  repeated?: number;
  mistakes?: SheetMistake[];
  templates?: NewTemplate[];
  revised?: { values?: ParamValues };
};

export type NewTemplate = { id: string; version: number; name: string; original?: string };

export type Revision = { taskId: string; templateId?: string; version?: number; photo?: string };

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

export type JobActionsView = {
  correct: boolean;
  cancel: boolean;
  fixFiles: boolean;
  decide: 'approve' | 'retry' | null;
  retry: boolean;
  withdrawFailed: boolean;
  waitsForParents: boolean;
  openForParents: boolean;
  attention: boolean;
  notice: boolean;
  withdraw: boolean;
};

export type InboxJob = Omit<Job, 'find'> & {
  find?: FindView;
  newSubject: string;
  newLanguages?: LanguageProfile[];
  actions: JobActionsView;
  progress?: JobProgressView;
  files?: BatchFileView[];
  unchecked?: number[];
  templates?: TemplateView[];
};

export type TemplateView = { id: string; version: number; name: string; original?: string; replica?: KidScene };

export type StepState = 'done' | 'running' | 'next';

export type JobAgent = { agent?: AgentId; insteadOf?: AgentId };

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
  // Why optional: jobs from older versions have no kind; then "file" decides.
  kind?: JobKind;
  worksheetId?: string;
  revision?: Revision;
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

export type JobReference = {
  request: { reason: string; focus?: string };
  lessonIds: string[];
  draft?: ReferenceDraft;
  referenceId?: string;
  noticed?: boolean;
};

export type JobLesson = {
  request: { objective: string; focus?: string; reason: string };
  draft?: LessonDraft;
  lessonId?: string;
  noticed?: boolean;
};

export type JobEndNoteView = { kidId: string; jobId: string; kind: JobKind; outcome: 'done' | 'failed' };
