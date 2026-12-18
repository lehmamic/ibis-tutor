import { addDays } from '../../../shared/contracts/dates.ts';
import type { Session } from '../../domain/kids/types.ts';
import { itemIdOf } from '../../domain/methods/itemGroups.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import { type LearningPhase, PHASE_LABELS, topicPhase } from '../../domain/methods/phase.ts';
import { baseItemId, type StumblingBlock } from '../../domain/methods/stumblingBlocks.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import { formatNumber, MAX_RECORD_ITEMS } from '../../domain/records/LearningRecordLog.ts';
import type { LearningRecord } from '../../domain/records/types.ts';
import { inLimit } from '../../domain/topics/scope.ts';
import { selfRatingFits } from '../../domain/topics/selfRatingFit.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { PracticeScope, SelfRating, TopicProps } from '../../domain/topics/types.ts';
import { type LearningContent, learningItems, listeningIn } from './learningItems.ts';
import { readableSessions } from './topicBlocks.ts';

// Why 200: the first answer to an item can lie far back; 200 sessions are months of practice.
export const STATE_SESSIONS = 200;

// Why a week: «letzte Woche» is what the kid can compare its own rating with.
export const RECENT_RESULT_DAYS = 7;

export type TopicState = {
  topicId: string;
  topic: string;
  method: string;
  phase: LearningPhase;
  label: string;
  total: number;
  practised: number;
  neverPractised: number;
  due: number;
  secure: number;
  inProgress: number;
  dueSecure: number;
  boxes?: number[];
  lastPractised: string | null;
  blocks: Omit<StumblingBlock, 'itemIds'>[];
  records: { id: string; title: string }[];
  selfRating: (SelfRating & { counts: boolean; fits?: boolean }) | null;
  recent: { right: number; total: number };
  firstTry: string[];
  priorKnown: number;
};

export type TopicStateSource = {
  methods: MethodToolbox;
  topics: readonly TopicProps[];
  content: LearningContent;
  states: ItemStates;
  sessions: readonly Session[];
  ratings: Readonly<Record<string, SelfRating>>;
  known: ReadonlySet<string>;
  blocks: ReadonlyMap<string, { active: readonly StumblingBlock[] }>;
  records?: readonly Pick<LearningRecord, 'number' | 'title' | 'topicIds' | 'supersededBy'>[];
  today: string;
};

type Answer = { id: string; correct: boolean; date: string };

function answersInOrder(sessions: readonly Session[]): Answer[] {
  return readableSessions(sessions)
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((s) =>
      s.tasks.flatMap((t) => {
        const id = itemIdOf(t);
        return id ? [{ id: baseItemId(id), correct: t.correct, date: s.date.slice(0, 10) }] : [];
      }),
    );
}

// Why a limit: an exam over «nur Wörter S. 10–11» counts only those items, wherever and whenever they were practised.
export function topicState(
  source: TopicStateSource,
  topic: TopicProps,
  scope?: Omit<PracticeScope, 'topicIds'>,
): TopicState {
  const { methods, topics, content, states, ratings, known, today } = source;
  const limit = scope?.limit;
  const own = <T extends { topicId?: string }>(list: readonly T[], kind: 'task' | 'word') =>
    list.filter((x) => canonical(topics, x.topicId)?.id === topic.id && inLimit(limit, x, kind));
  const items = learningItems({
    tasks: own(content.tasks, 'task'),
    words: own(content.words, 'word'),
    subjects: listeningIn(content.subjects, scope),
  });
  const heard = new Set(items.filter((i) => i.heardWordId).map((i) => i.id));
  const ids = new Set(items.map((i) => i.id));
  const method = methods.ofTopic(topic);
  const summary = method.summary(items, states, today);
  const phase = topicPhase(summary);
  const answers = answersInOrder(source.sessions).filter((a) => ids.has(a.id));
  const first = new Map<string, boolean>();
  for (const a of answers) if (!first.has(a.id)) first.set(a.id, a.correct);
  const since = addDays(today, -RECENT_RESULT_DAYS);
  const lastWeek = answers.filter((a) => a.date > since);
  const recent = { right: lastWeek.filter((a) => a.correct).length, total: lastWeek.length };
  const rating = ratings[topic.id];
  const sinceRating = rating ? lastWeek.filter((a) => a.date > rating.date) : [];
  const fits =
    rating && summary.practised
      ? selfRatingFits(rating.level, {
          right: sinceRating.filter((a) => a.correct).length,
          total: sinceRating.length,
        })
      : undefined;
  const blocks = (source.blocks.get(topic.id)?.active ?? []).filter(
    (b) => !limit || b.itemIds.length === 0 || b.itemIds.some((id) => ids.has(id)),
  );
  const lastPractised =
    [...ids]
      .map((id) => states[id]?.last)
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? null;
  return {
    topicId: topic.id,
    topic: topic.name,
    method: method.name,
    phase,
    label: PHASE_LABELS[phase],
    total: summary.total,
    practised: summary.practised,
    neverPractised: summary.total - summary.practised,
    due: summary.due,
    secure: summary.secure,
    inProgress: summary.practised - summary.secure,
    dueSecure: summary.dueSecure,
    ...(summary.boxes ? { boxes: summary.boxes } : {}),
    lastPractised,
    blocks: blocks.map(({ itemIds: _, ...block }) => block),
    records: (source.records ?? [])
      .filter((r) => r.supersededBy === undefined && r.topicIds.includes(topic.id))
      .map((r) => ({ id: formatNumber(r.number), title: r.title })),
    selfRating: rating ? { ...rating, counts: summary.practised === 0, ...(fits === undefined ? {} : { fits }) } : null,
    recent,
    firstTry: [...first]
      .filter(([id, right]) => right && !known.has(id) && !heard.has(id))
      .map(([id]) => id)
      .slice(0, MAX_RECORD_ITEMS),
    priorKnown: [...ids].filter((id) => known.has(id)).length,
  };
}
