import type { QuestionPart, TaskCheck } from '../content/types.ts';
import type { LanguageTag } from '../languages/types.ts';
import type { ParamValues, RepresentationTemplate } from '../representations/types.ts';

export const BLOCK_TYPES = ['text', 'example', 'rule', 'picture', 'question', 'glossary', 'lesson'] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export type LessonSource = { materialId: string; page?: string };

export type MainSource = LessonSource & { label: string };

export type TextBlock = { type: 'text'; text: string; lang?: LanguageTag; source: LessonSource };

export type ExampleBlock = {
  type: 'example';
  problem: string;
  lang?: LanguageTag;
  steps: string[];
  result: string;
  check?: TaskCheck;
  source: LessonSource;
};

export type RuleBlock = { type: 'rule'; text: string; lang?: LanguageTag; source: LessonSource };

export type PictureBlock = {
  type: 'picture';
  template: RepresentationTemplate;
  values: ParamValues;
  caption: string;
  source: LessonSource;
};

export type QuestionKind = 'choice' | 'number' | 'word';

export type QuestionBlock = {
  type: 'question';
  kind: QuestionKind;
  question: QuestionPart[];
  choices?: string[];
  solutions: string[];
  answerLang?: LanguageTag;
  explain: string;
  check?: TaskCheck;
  source: LessonSource;
};

export type GlossaryBlock = { type: 'glossary'; term: string; text: string };

export type LessonLinkBlock = { type: 'lesson'; lessonId: string; text: string };

export type LessonBlock =
  TextBlock | ExampleBlock | RuleBlock | PictureBlock | QuestionBlock | GlossaryBlock | LessonLinkBlock;

export type MissingBlock = { block: string; why: string };

export type LessonRequest = { objective: string; focus?: string; reason: string };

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

export type LessonApprover = 'parents' | 'learner' | 'app';

export type LessonStatus = 'ready' | 'withdrawn';

export type LessonProgress = { solved: number[]; finished?: string };

export type LessonProps = LessonDraft & {
  id: string;
  subject: string;
  topicId: string;
  focus?: string;
  jobId: string;
  created: string;
  by: LessonApprover;
  status: LessonStatus;
  progress: LessonProgress;
};

export type LessonsFile = LessonProps[];

export type JobLesson = { request: LessonRequest; draft?: LessonDraft; lessonId?: string; noticed?: boolean };

export type ReferenceBlock = Exclude<LessonBlock, QuestionBlock>;

export type ReferenceRequest = { reason: string; focus?: string };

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
  by: LessonApprover;
  lessonIds: string[];
};

export type ReferenceStatus = 'ready' | 'withdrawn';

export type ReferenceProps = {
  id: string;
  subject: string;
  topicId: string;
  status: ReferenceStatus;
  versions: ReferenceVersion[];
};

export type ReferencesFile = ReferenceProps[];

export type JobReference = {
  request: ReferenceRequest;
  lessonIds: string[];
  draft?: ReferenceDraft;
  referenceId?: string;
  noticed?: boolean;
  restart?: true;
};
