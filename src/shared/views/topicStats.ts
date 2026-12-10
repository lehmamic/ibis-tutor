export type TopicStat = {
  taskIds: string[];
  wordIds: string[];
  materialIds: string[];
  goalIds: string[];
  blocks: { fromPractice: { tag: string; n: number }[]; fromSheets: string[] };
  lastActive: string;
  current: boolean;
  rate: number | null;
  tagRates: Record<string, number | null>;
};

export type TopicStatsView = Record<string, TopicStat>;
