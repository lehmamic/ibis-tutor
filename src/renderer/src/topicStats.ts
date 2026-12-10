// topicStats.ts – What the pages know about each topic. The main process works it out (GetTopicStats); here it is
// only looked up and its ids turned back into the store's tasks, words, material and goals.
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
  blocks: { fromPractice: [], fromSheets: [] },
  lastActive: '',
  current: false,
  rate: null,
  tagRates: {},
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
      rate: (t: TopicRef) => of(t).rate, // tasks and flashcards together
      tagRate: (t: TopicRef, tag: string) => of(t).tagRates[tag] ?? null,
    };
  }, [stats, tasks, words, material, goals]);
}
