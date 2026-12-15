import { addDays } from '../../../shared/contracts/dates.ts';
import type { Task, Word } from '../../domain/content/types.ts';
import type { Session } from '../../domain/kids/types.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import { type LearningPhase, PHASE_LABELS, topicPhase } from '../../domain/methods/phase.ts';
import type { ItemStates } from '../../domain/methods/types.ts';
import { practiceBlocks, SHOWN_PRACTICE_BLOCKS } from '../../domain/progress/stumblingBlocks.ts';
import { MAX_RECORD_ITEMS } from '../../domain/records/LearningRecordLog.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { SelfRating, TopicProps } from '../../domain/topics/types.ts';
import { learningItems } from './learningItems.ts';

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
  blocks: { tag: string; n: number }[];
  selfRating: (SelfRating & { counts: boolean }) | null;
  recent: { right: number; total: number };
  firstTry: string[];
  priorKnown: number;
};

export type TopicStateSource = {
  methods: MethodToolbox;
  topics: readonly TopicProps[];
  content: { tasks: readonly Task[]; words: readonly Word[] };
  states: ItemStates;
  sessions: readonly Session[];
  ratings: Readonly<Record<string, SelfRating>>;
  known: ReadonlySet<string>;
  today: string;
};

// Why 30: the topic page counts stumbling blocks over the same last sessions (topicActivity).
const BLOCK_SESSIONS = 30;

const latest = (sessions: readonly Session[]) =>
  [...sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, BLOCK_SESSIONS);

const baseOf = (id: string): string => id.replace(/~[vw]\d+$/, '');

type Answer = { id: string; correct: boolean; date: string };

function answersInOrder(sessions: readonly Session[]): Answer[] {
  return [...sessions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .flatMap((s) =>
      s.tasks.flatMap((t) => {
        const id = t.wordId ?? t.taskId;
        return id ? [{ id: baseOf(id), correct: t.correct, date: s.date.slice(0, 10) }] : [];
      }),
    );
}

export function topicState(source: TopicStateSource, topic: TopicProps): TopicState {
  const { methods, topics, content, states, ratings, known, today } = source;
  const own = <T extends { topicId?: string }>(list: readonly T[]) =>
    list.filter((x) => canonical(topics, x.topicId)?.id === topic.id);
  const items = learningItems({ tasks: own(content.tasks), words: own(content.words) });
  const ids = new Set(items.map((i) => i.id));
  const method = methods.ofTopic(topic);
  const summary = method.summary(items, states, today);
  const phase = topicPhase(summary);
  const answers = answersInOrder(source.sessions).filter((a) => ids.has(a.id));
  const first = new Map<string, boolean>();
  for (const a of answers) if (!first.has(a.id)) first.set(a.id, a.correct);
  const since = addDays(today, -RECENT_RESULT_DAYS);
  const lastWeek = answers.filter((a) => a.date > since);
  const rating = ratings[topic.id];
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
    blocks: practiceBlocks(latest(source.sessions), {
      subjectId: topic.subject,
      counts: (id) => ids.has(baseOf(id)),
      limit: SHOWN_PRACTICE_BLOCKS,
    }),
    selfRating: rating ? { ...rating, counts: summary.practised === 0 } : null,
    recent: { right: lastWeek.filter((a) => a.correct).length, total: lastWeek.length },
    firstTry: [...first]
      .filter(([id, right]) => right && !known.has(id))
      .map(([id]) => id)
      .slice(0, MAX_RECORD_ITEMS),
    priorKnown: [...ids].filter((id) => known.has(id)).length,
  };
}
