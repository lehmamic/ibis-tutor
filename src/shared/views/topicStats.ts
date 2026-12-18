import type { Diagnosis, Session } from './kids.ts';
import type { Direction } from './languages.ts';
import type { NextExamView } from './plan.ts';
import type { SelfRating } from './topics.ts';
import type { RecordKind } from './workspace.ts';

export type ResultBand = 'good' | 'ok' | 'weak';

export type TopicPart = { tag: string; count: number; rate: number | null; band: ResultBand | null };

export type LearningStateView = { total: number; practised: number; due: number; secure: number; dueSecure: number };

export type TopicBlockView = { label: string; source: 'practice' | 'sheet'; n: number; stuck: boolean };

export type LearningPhaseView = 'overview' | 'consolidate' | 'maintain';

export type TopicStateView = LearningStateView & {
  method: string;
  phase: LearningPhaseView;
  phaseLabel: string;
  neverPractised: number;
  inProgress: number;
  boxes?: number[];
  selfRating?: SelfRating & { fits?: boolean };
};

export type TopicStat = {
  taskIds: string[];
  wordIds: string[];
  materialIds: string[];
  goalIds: string[];
  blocks: TopicBlockView[];
  lastActive: string;
  current: boolean;
  rate: number | null;
  band: ResultBand | null;
  parts: TopicPart[];
  state: TopicStateView;
  nextExam?: NextExamView;
  makingExercises: boolean;
  tile: boolean;
};

export type TopicStatsView = Record<string, TopicStat>;

export type ItemAnswerView = {
  date: string;
  mode: Session['mode'];
  correct: boolean;
  attempts: number;
  diagnosis?: Diagnosis;
};

export type TopicItemView = {
  id: string;
  direction?: Direction;
  kind: 'task' | 'word';
  question: string;
  box: number | null;
  last: string | null;
  answers: ItemAnswerView[];
};

export type TopicRecordView = {
  id: string;
  kind: RecordKind;
  title: string;
  text: string;
  created: string;
  supersededBy?: string;
};

export type TopicDetailsView = { state: TopicStateView; items: TopicItemView[]; records: TopicRecordView[] };
