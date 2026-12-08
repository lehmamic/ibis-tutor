// topicStats.ts – What the pages know about each live topic (GetTopicStats): its tasks, words, material and goals
// by id, its stumbling blocks, how well it sits (right on the first try in recent sessions), when it was last
// worked on and whether it is current (on a card) or rests in the list below.
export type TopicStat = {
  taskIds: string[];
  wordIds: string[];
  materialIds: string[];
  goalIds: string[];
  blocks: { fromPractice: { tag: string; n: number }[]; fromSheets: string[] };
  // The day it was last worked on (made, new material, practised), "" when never.
  lastActive: string;
  current: boolean;
  // Tasks and flashcards together; null when not practised yet.
  rate: number | null;
  // The rate per tag of its tasks (Task.topic).
  tagRates: Record<string, number | null>;
};

// By topic id.
export type TopicStatsView = Record<string, TopicStat>;
