import type { QuestionPart, TaskCheck } from './content.ts';
import type { KidScene, ParamValues, RepresentationTemplate } from './representations.ts';

export type LessonSource = { materialId: string; page?: string };

export type MainSource = LessonSource & { label: string };

export type LessonBlock =
  | { type: 'text' | 'rule'; text: string; source: LessonSource }
  | { type: 'example'; problem: string; steps: string[]; result: string; check?: TaskCheck; source: LessonSource }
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
  | { type: 'text' | 'rule'; text: string; source: string }
  | { type: 'example'; problem: string; steps: string[]; result: string; source: string }
  | { type: 'picture'; scene: KidScene; caption: string; source: string }
  | {
      type: 'question';
      block: number;
      kind: 'choice' | 'number' | 'word';
      question: QuestionPart[];
      choices?: string[];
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
