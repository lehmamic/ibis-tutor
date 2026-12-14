import type { NextExamView } from './plan.ts';

export type ResultBand = 'good' | 'ok' | 'weak';

export type TopicPart = { tag: string; count: number; rate: number | null; band: ResultBand | null };

export type LearningStateView = { total: number; practised: number; due: number; secure: number };

export type TopicStateView = LearningStateView & { method: string };

export type TopicStat = {
  taskIds: string[];
  wordIds: string[];
  materialIds: string[];
  goalIds: string[];
  blocks: { fromPractice: { tag: string; n: number }[]; fromSheets: string[] };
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
