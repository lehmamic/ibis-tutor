import type { MethodSummary } from './types.ts';

export const LEARNING_PHASES = ['overview', 'consolidate', 'maintain'] as const;

export type LearningPhase = (typeof LEARNING_PHASES)[number];

export const PHASE_LABELS: Readonly<Record<LearningPhase, string>> = {
  overview: 'Überblick',
  consolidate: 'Festigen',
  maintain: 'Halten',
};

// Why computed and never stored: new material in a topic brings it back to the overview by itself.
export function topicPhase({ total, practised, secure }: MethodSummary): LearningPhase {
  if (!total || practised < total) return 'overview';
  return secure === total ? 'maintain' : 'consolidate';
}
