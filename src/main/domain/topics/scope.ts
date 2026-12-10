import { SHEET_TASKS } from '../worksheets/Worksheet.ts';
import { canonical } from './Topic.ts';

type TopicLike = { id: string; mergedInto?: string; subject?: string };

export function oneTopic<T extends TopicLike>(topics: readonly T[], ids: (string | undefined)[]): T | undefined {
  const found = new Set(ids.map((id) => canonical(topics, id)));
  return found.size === 1 ? [...found][0] : undefined;
}

export const liveTopics = <T extends TopicLike>(topics: readonly T[]): T[] => topics.filter((t) => !t.mergedInto);

export const sameTopic = (topics: readonly TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonical(topics, a);
  return !!x && x.id === canonical(topics, b)?.id;
};

export const liveScope = (topics: readonly TopicLike[], scope: string[]): string[] => [
  ...new Set(scope.map((id) => canonical(topics, id)?.id).filter((id): id is string => !!id)),
];

export const subjectScope = (topics: readonly TopicLike[], subject: string, ids: (string | undefined)[]): string[] => [
  ...new Set(
    ids
      .map((id) => canonical(topics, id))
      .filter((t) => t?.subject === subject)
      .map((t) => t!.id),
  ),
];

// Why: a step whose topic is gone falls back to its goal's topics of this subject, never to the whole subject.
export const practiceScope = (
  topics: readonly TopicLike[],
  step: { topicId?: string; subject?: string } | undefined,
  goal: { topicIds?: string[]; subject?: string } | undefined,
): string[] => {
  const of = (subject: string | undefined, ids: string[]) =>
    subject ? subjectScope(topics, subject, ids) : liveScope(topics, ids);
  const own = step?.topicId ? of(step.subject ?? goal?.subject, [step.topicId]) : [];
  return own.length ? own : of(goal?.subject, goal?.topicIds ?? []);
};

export const inScope = (topics: readonly TopicLike[], scope: string[], topicId: string | undefined): boolean => {
  const live = liveScope(topics, scope);
  return !live.length || live.includes(canonical(topics, topicId)?.id ?? '');
};

export const scopeItems = <T extends { subject: string; topicId?: string }>(
  topics: readonly TopicLike[],
  subject: string,
  scope: string[],
  all: readonly T[],
): T[] => all.filter((x) => x.subject === subject && inScope(topics, scope, x.topicId));

export const goalLevels = <L>(
  topics: readonly TopicLike[],
  goal: { topicIds?: string[]; topics?: string[]; topicLevels?: Record<string, L> },
): Record<string, L> => {
  const keys = goal.topicIds?.length ? liveScope(topics, goal.topicIds) : (goal.topics ?? []);
  const live = liveLevels(topics, goal.topicLevels);
  return Object.fromEntries(keys.filter((k) => k in live).map((k) => [k, live[k]]));
};

// Why: a level given to the topic merged into wins over one kept under a merged id.
export const liveLevels = <L>(
  topics: readonly TopicLike[],
  levels: Record<string, L> | undefined,
): Record<string, L> => {
  const out: Record<string, L> = {};
  for (const [key, level] of Object.entries(levels ?? {})) {
    const live = topics.some((t) => t.id === key) ? canonical(topics, key)?.id : key;
    if (live && (live === key || !(live in (levels ?? {})))) out[live] = level;
  }
  return out;
};

export type ScopeUse = 'sheet' | 'screen' | 'flashcards' | 'mixed';

export const scopeEnough = (use: ScopeUse, tasks: number, words: number): boolean =>
  use === 'sheet'
    ? tasks >= SHEET_TASKS.min
    : use === 'flashcards'
      ? words > 0
      : use === 'mixed'
        ? tasks > 0
        : tasks + words > 0;

// Why widen checks the whole subject: «Diesmal ganzes Fach» is offered only when it has enough tasks.
export type ScopeWay = { thin: boolean; widen: boolean };

export const scopeWays = <K extends string>(
  topics: readonly TopicLike[],
  subject: string,
  scope: string[],
  ways: Record<K, ScopeUse>,
  tasks: readonly { subject: string; topicId?: string }[],
  words: readonly { subject: string; topicId?: string }[],
): Record<K, ScopeWay> => {
  const n = (s: string[], all: readonly { subject: string; topicId?: string }[]) =>
    scopeItems(topics, subject, s, all).length;
  const out = {} as Record<K, ScopeWay>;
  for (const k of Object.keys(ways) as K[]) {
    const thin = scope.length > 0 && !scopeEnough(ways[k], n(scope, tasks), n(scope, words));
    out[k] = { thin, widen: thin && scopeEnough(ways[k], n([], tasks), n([], words)) };
  }
  return out;
};
