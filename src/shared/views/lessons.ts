import type { QuestionPart, TaskCheck } from './content.ts';
import type { LanguageTag } from './languages.ts';
import type { KidScene, ParamValues, RepresentationTemplate } from './representations.ts';

export type LessonSource = { materialId: string; page?: string };

export type MainSource = LessonSource & { label: string };

export type LessonBlock =
  | { type: 'text' | 'rule'; text: string; lang?: LanguageTag; source: LessonSource }
  | {
      type: 'example';
      problem: string;
      lang?: LanguageTag;
      steps: string[];
      result: string;
      check?: TaskCheck;
      source: LessonSource;
    }
  | {
      type: 'picture';
      template: RepresentationTemplate;
      values: ParamValues;
      caption: string;
      source: LessonSource;
    }
  | {
      type: 'question';
      kind: 'choice' | 'number' | 'word';
      question: QuestionPart[];
      choices?: string[];
      solutions: string[];
      answerLang?: LanguageTag;
      explain: string;
      check?: TaskCheck;
      source: LessonSource;
    }
  | { type: 'glossary'; term: string; text: string }
  | { type: 'lesson'; lessonId: string; text: string };

export type MissingBlock = { block: string; why: string };

export type LessonDraft = {
  title: string;
  objective: string;
  purpose: string;
  afterwards: string;
  mainSource: MainSource;
  blocks: LessonBlock[];
  missing: MissingBlock[];
  dropped: number;
};

export type Lesson = LessonDraft & {
  id: string;
  subject: string;
  topicId: string;
  focus?: string;
  jobId: string;
  created: string;
  by: 'parents' | 'learner' | 'app';
  status: 'ready' | 'withdrawn';
  progress: { solved: number[]; finished?: string };
};

export type LessonBlockView =
  | { type: 'text' | 'rule'; text: string; lang?: LanguageTag; source: string }
  | { type: 'example'; problem: string; lang?: LanguageTag; steps: string[]; result: string; source: string }
  | { type: 'picture'; scene: KidScene; caption: string; source: string }
  | {
      type: 'question';
      block: number;
      kind: 'choice' | 'number' | 'word';
      question: QuestionPart[];
      choices?: string[];
      answerLang?: LanguageTag;
      solved: boolean;
      source: string;
    }
  | { type: 'glossary'; term: string; definition: string; text: string }
  | { type: 'lesson'; lessonId: string; title: string; text: string };

export type LessonView = {
  id: string;
  subject: string;
  topic: string;
  title: string;
  objective: string;
  purpose: string;
  afterwards: string;
  mainSource: string;
  blocks: LessonBlockView[];
  hidden: number;
  questions: number;
  open: number | null;
  finished: boolean;
};

export type LessonStatusView = 'writing' | 'waiting' | 'ready';

export type LessonListItem = {
  id: string;
  title: string;
  objective: string;
  focus?: string;
  status: LessonStatusView;
  finished: boolean;
  missing: MissingBlock[];
};

export type LessonFeedback = { correct: boolean; explain?: string; open: number | null };

export type LessonApproval = 'review' | 'direct';

export type ReferenceBlock = Exclude<LessonBlock, { type: 'question' }>;

export type ReferenceDraft = {
  title: string;
  mainSource: MainSource;
  blocks: ReferenceBlock[];
  missing: MissingBlock[];
  dropped: number;
};

export type ReferenceVersion = ReferenceDraft & {
  version: number;
  jobId: string;
  created: string;
  by: 'parents' | 'learner' | 'app';
  lessonIds: string[];
};

export type Reference = {
  id: string;
  subject: string;
  topicId: string;
  status: 'ready' | 'withdrawn';
  versions: ReferenceVersion[];
};

export type ReferenceBlockView = Exclude<LessonBlockView, { type: 'question' }>;

export type ReferenceVersionItem = { version: number; title: string; created: string; by: ReferenceVersion['by'] };

export type ReferenceView = {
  id: string;
  subjectId: string;
  subject: string;
  topicId: string;
  topic: string;
  title: string;
  mainSource: string;
  version: number;
  latest: number;
  created: string;
  blocks: ReferenceBlockView[];
};

export type ReferenceListItem = {
  id?: string;
  topicId: string;
  topic: string;
  status: Reference['status'] | null;
  pending: Exclude<LessonStatusView, 'ready'> | null;
  title: string;
  version?: number;
  versions: ReferenceVersionItem[];
  missing: MissingBlock[];
};

export type ReferenceList = { mockExam: boolean; items: ReferenceListItem[] };

export type GlossaryEntryView = { term: string; definition: string };

export type GlossaryPageView = { subjectId: string; subject: string; terms: GlossaryEntryView[] };
