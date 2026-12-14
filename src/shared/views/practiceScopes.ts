import type { LearningStateView } from './topicStats.ts';

export type ScopeUse = 'sheet' | 'screen' | 'flashcards' | 'mixed';

export type ScopeWayView = { enough: boolean; thin: boolean; widen: boolean };

export type PracticeScopeView = {
  subject: string;
  topicIds: string[];
  limited: boolean;
  tasks: number;
  words: number;
  empty: boolean;
  learning: LearningStateView;
  methods: string[];
  ways: Record<ScopeUse, ScopeWayView>;
};

export type PracticeScopesView = {
  steps: Record<string, PracticeScopeView>;
  goals: Record<string, PracticeScopeView>;
  topics: Record<string, PracticeScopeView>;
  subjects: Record<string, PracticeScopeView>;
};
