export type TopicStatus = 'active' | 'done';

export type MethodChooser = 'ibis' | 'parents';

export type TopicProps = {
  id: string;
  subject: string;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean;
  objectives?: string[];
  method?: string;
  methodBy?: MethodChooser;
  // Why keep merged topics: ids that jobs, practices or sessions still hold must lead to the topic that took over.
  mergedInto?: string;
};

export type TopicOrigin = 'kid' | 'goal' | 'material';

export const LIMIT_KINDS = ['words', 'tasks'] as const;
export type LimitKind = (typeof LIMIT_KINDS)[number];
export type ResolvedLimit = { kinds?: LimitKind[]; materialIds?: string[]; tags?: string[] };
export type ScopeLimit = ResolvedLimit & { text: string };
export type GoalScope = { topicIds: string[]; limit?: ScopeLimit; listening?: boolean };
// Why listening may be missing: without a goal the subject's own setting decides.
export type PracticeScope = { topicIds: string[]; limit?: ResolvedLimit; listening?: boolean };
export type ScopeItem = { topicId?: string; materialId?: string; topic?: string; wordId?: string };
export type ItemKind = 'word' | 'task';

export const SELF_RATING_LEVELS = ['known', 'unsure', 'new'] as const;
export type SelfRatingLevel = (typeof SELF_RATING_LEVELS)[number];
export type SelfRating = { level: SelfRatingLevel; date: string };
export type SelfRatingFile = Record<string, SelfRating>;
