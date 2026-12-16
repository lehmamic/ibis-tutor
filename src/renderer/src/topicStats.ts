import { useMemo } from 'react';

import type { TopicStat } from '../../shared/views/topicStats.ts';
import { useKid } from './store.tsx';

type Kid = ReturnType<typeof useKid>;
type TopicRef = { id: string };

const EMPTY: TopicStat = {
  taskIds: [],
  wordIds: [],
  materialIds: [],
  goalIds: [],
  blocks: [],
  lastActive: '',
  current: false,
  rate: null,
  band: null,
  parts: [],
  state: {
    method: '',
    phase: 'overview',
    phaseLabel: '',
    total: 0,
    practised: 0,
    neverPractised: 0,
    inProgress: 0,
    due: 0,
    secure: 0,
    dueSecure: 0,
  },
  makingExercises: false,
  tile: false,
};

const pick = <T extends { id: string }>(items: T[], ids: string[]): T[] => {
  const wanted = new Set(ids);
  return items.filter((x) => wanted.has(x.id));
};

export type TopicStats = ReturnType<typeof useTopicStats>;
export function useTopicStats() {
  const { stats, tasks, words, material, goals }: Kid = useKid();
  return useMemo(() => {
    const of = (t: TopicRef) => stats[t.id] ?? EMPTY;
    return {
      ofTopic: (t: TopicRef) => pick(tasks, of(t).taskIds),
      wordsOf: (t: TopicRef) => pick(words, of(t).wordIds),
      materialOf: (t: TopicRef) => pick(material, of(t).materialIds),
      goalsOf: (t: TopicRef) => pick(goals, of(t).goalIds),
      blocks: (t: TopicRef) => of(t).blocks,
      lastActive: (t: TopicRef) => of(t).lastActive,
      isCurrent: (t: TopicRef) => of(t).current,
      rate: (t: TopicRef) => of(t).rate,
      band: (t: TopicRef) => of(t).band,
      parts: (t: TopicRef) => of(t).parts,
      state: (t: TopicRef) => of(t).state,
      nextExam: (t: TopicRef) => of(t).nextExam,
      makingExercises: (t: TopicRef) => of(t).makingExercises,
      isTile: (t: TopicRef) => of(t).tile,
    };
  }, [stats, tasks, words, material, goals]);
}
