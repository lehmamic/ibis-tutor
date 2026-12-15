import type { SubjectId } from './kids.ts';

export type TopicStatus = 'active' | 'done';

export type SelfRatingLevel = 'known' | 'unsure' | 'new';
export type SelfRating = { level: SelfRatingLevel; date: string };

export type Topic = {
  id: string;
  subject: SubjectId;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean;
  objectives?: string[];
  method?: string;
  methodBy?: 'ibis' | 'parents';
  // Why kept: an id a job, practice or session still holds must lead to the topic that took over, never into nothing.
  mergedInto?: string;
};

export type TopicsView = {
  all: Topic[];
  live: Topic[];
  liveId: Record<string, string>;
};
