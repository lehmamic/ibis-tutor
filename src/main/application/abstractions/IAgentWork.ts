import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { QuestionPart, Task } from '../../domain/content/types.ts';
import type { LanguageTag } from '../../domain/languages/types.ts';
import type { MainSource, ReferenceBlock } from '../../domain/lessons/types.ts';
import type { JobActivity } from '../../domain/material/jobProgress.ts';
import type { Job } from '../../domain/material/types.ts';
import type { FieldGuide } from '../../domain/representations/kidScene.ts';
import type { ParamValues, RepresentationTemplate } from '../../domain/representations/types.ts';
import type { DifficultyWish } from '../../domain/workspace/difficultyWish.ts';
import type { SchoolWay } from '../../domain/workspace/schoolWays.ts';
import type { IAgentWording } from './IAgentWording.ts';

export type AgentOrder = (w: IAgentWording) => string;

export type MaterialOrder = {
  instructions: (w: IAgentWording, library: boolean) => string;
  fromText: (text: string) => string;
  fromFiles: (paths: string[]) => string;
};

export type RevisionFiles = { original?: string; photo?: string; material: string[] };
export type RevisionOrder = { instructions: AgentOrder; files: (paths: RevisionFiles) => string[] };

export type AvatarOrder = { instructions: string; prompt: string };

export type KnownLanguages = { languages?: { tag: LanguageTag; described: boolean }[] };

export type MaterialPrompt = {
  context: {
    subjects: ({ id: string; name: string; schoolWays?: SchoolWay[] } & KnownLanguages)[];
    topics: { id: string; subject: string; name: string; done?: true }[];
    goals: {
      id: string;
      title: string;
      subject: string;
      date?: string;
      topicIds?: string[];
      limit?: string;
      aim?: string;
    }[];
  };
  files: string[];
  order: MaterialOrder;
};

export type ExercisesPrompt = KnownLanguages & {
  order: AgentOrder;
  age: number;
  subject: string;
  topic?: string;
  stumblingBlocks: string[];
  schoolWays?: SchoolWay[];
  difficulty?: DifficultyWish;
  unclear?: { question?: string; text: string }[];
  words: [string, string][];
  earlierTasks: QuestionPart[][];
  homework?: string[];
  sources: { title: string; summary: string }[];
};

export type SheetToRead = {
  checked: false;
  order: AgentOrder;
  sheetId: string;
  code: string;
  title: string;
  scans: string[];
  tasks: { n: number; question: string; kind: Task['kind']; choices?: string[]; fields?: FieldGuide[] }[];
};

export type SheetToDiagnose = {
  order: AgentOrder;
  sheetId: string;
  tasks: { n: number; question: string; solution: string; read: string; work?: string }[];
  schoolWays?: SchoolWay[];
};

export type RevisionPrompt = {
  order: RevisionOrder;
  question: string;
  name: string;
  template?: RepresentationTemplate;
  values?: ParamValues;
  original?: string;
  photo?: string;
  material: string[];
};

export type SourceSearchPrompt = {
  order: AgentOrder;
  subject: string;
  topic?: string;
  grade?: string;
  book?: string;
  gap: string;
  url?: string;
  avoid: string[];
};

export type LessonPrompt = {
  order: AgentOrder;
  subject: string;
  topic: string;
  math: boolean;
  objective: string;
  focus?: string;
  reason: string;
  schoolWays?: SchoolWay[];
  schoolWayPhotos?: string[];
  objectives: string[];
  mission?: string;
  nextExam?: { title: string; date: string };
  age: number;
  grade?: string;
  sources: { materialId: string; title: string; useFor?: string; files: string[]; text?: string; web?: string }[];
  glossary: string[];
  lessons: { id: string; title: string; objective: string }[];
};

export type ReferencePrompt = {
  order: AgentOrder;
  subject: string;
  topic: string;
  math: boolean;
  reason: string;
  focus?: string;
  schoolWays?: SchoolWay[];
  schoolWayPhotos?: string[];
  objectives: string[];
  age: number;
  grade?: string;
  current: { version: number; title: string; mainSource: MainSource; blocks: ReferenceBlock[] } | null;
  newLessons: { id: string; title: string; objective: string; blocks: ReferenceBlock[] }[];
  sources: LessonPrompt['sources'];
  glossary: string[];
  lessons: { id: string; title: string; objective: string }[];
};

export type JobListener = {
  jobId: string;
  signal: AbortSignal;
  record(activity: JobActivity): Promise<void>;
};

export type AgentData = Record<string, unknown>;

export type MaterialAnswer = { answer: AgentData; pages: number };

export interface IAgentWork {
  readMaterial(kidId: string, job: Job, material: MaterialPrompt, listener: JobListener): Promise<MaterialAnswer>;
  makeExercises(kidId: string, exercises: ExercisesPrompt, listener: JobListener): Promise<AgentData>;
  readWorksheet(kidId: string, sheet: SheetToRead, listener: JobListener): Promise<AgentData>;
  diagnoseSheet(kidId: string, sheet: SheetToDiagnose, listener: JobListener): Promise<AgentData>;
  reviseRepresentation(kidId: string, job: Job, revision: RevisionPrompt, listener: JobListener): Promise<AgentData>;
  searchSources(prompt: SourceSearchPrompt, listener: JobListener): Promise<AgentData>;
  writeLesson(kidId: string, job: Job, prompt: LessonPrompt, listener: JobListener): Promise<AgentData>;
  writeReference(kidId: string, job: Job, prompt: ReferencePrompt, listener: JobListener): Promise<AgentData>;
  drawAvatar(order: AvatarOrder, folder: string): Promise<AvatarAnswer>;
  cancelAvatar(): void;
}
