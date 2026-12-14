import { SHEET_TASKS } from '../worksheets/Worksheet.ts';
import { canonical, sameName } from './Topic.ts';
import type { GoalScope, ItemKind, PracticeScope, ResolvedLimit, ScopeItem } from './types.ts';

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

export const WHOLE_SUBJECT: PracticeScope = { topicIds: [] };

export const isResolved = (limit: ResolvedLimit | undefined): boolean =>
  !!(limit?.kinds?.length || limit?.materialIds?.length || limit?.tags?.length);

export const resolvedPart = (limit: ResolvedLimit | undefined): ResolvedLimit | undefined =>
  limit && isResolved(limit)
    ? {
        ...(limit.kinds?.length ? { kinds: [...limit.kinds] } : {}),
        ...(limit.materialIds?.length ? { materialIds: [...limit.materialIds] } : {}),
        ...(limit.tags?.length ? { tags: [...limit.tags] } : {}),
      }
    : undefined;

export const isNarrowed = (scope: PracticeScope): boolean => scope.topicIds.length > 0 || !!scope.limit;

const kindOf = (item: ScopeItem, kind: ItemKind): ItemKind => (kind === 'task' && item.wordId ? 'word' : kind);

// Why a filter applies as soon as it is there, even empty: a broken limit must match nothing, never everything.
export const inLimit = (limit: ResolvedLimit | undefined, item: ScopeItem, kind: ItemKind): boolean => {
  if (!limit) return true;
  const { kinds, materialIds, tags } = limit;
  if (kinds && !kinds.includes(kindOf(item, kind) === 'word' ? 'words' : 'tasks')) return false;
  if (materialIds && !(item.materialId && materialIds.includes(item.materialId))) return false;
  if (tags && !tags.some((t) => !!item.topic && sameName(t, item.topic))) return false;
  return true;
};

// Why: a step whose topic is gone falls back to its goal's topics of this subject, never to the whole subject.
// A step keeps its goal's limit: it is always inside its exam's scope.
export const practiceScope = (
  topics: readonly TopicLike[],
  step: { topicId?: string; subject?: string } | undefined,
  goal: { scope?: GoalScope; subject?: string } | undefined,
): PracticeScope => {
  const of = (subject: string | undefined, ids: string[]) =>
    subject ? subjectScope(topics, subject, ids) : liveScope(topics, ids);
  const own = step?.topicId ? of(step.subject ?? goal?.subject, [step.topicId]) : [];
  const topicIds = own.length ? own : of(goal?.subject, goal?.scope?.topicIds ?? []);
  const limit = resolvedPart(goal?.scope?.limit);
  return { topicIds, ...(limit ? { limit } : {}) };
};

export const inTopics = (topics: readonly TopicLike[], topicIds: string[], topicId: string | undefined): boolean => {
  const live = liveScope(topics, topicIds);
  return !live.length || live.includes(canonical(topics, topicId)?.id ?? '');
};

export const inScope = (topics: readonly TopicLike[], scope: PracticeScope, item: ScopeItem, kind: ItemKind): boolean =>
  inTopics(topics, scope.topicIds, item.topicId) && inLimit(scope.limit, item, kind);

export const scopeItems = <T extends ScopeItem & { subject: string }>(
  topics: readonly TopicLike[],
  subject: string,
  scope: PracticeScope,
  all: readonly T[],
  kind: ItemKind,
): T[] => all.filter((x) => x.subject === subject && inScope(topics, scope, x, kind));

export const goalLevels = <L>(
  topics: readonly TopicLike[],
  goal: { scope?: GoalScope; topicLevels?: Record<string, L> },
): Record<string, L> => {
  const keys = liveScope(topics, goal.scope?.topicIds ?? []);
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
    ? tasks + words >= SHEET_TASKS.min
    : use === 'flashcards'
      ? words > 0
      : use === 'mixed'
        ? tasks > 0
        : tasks + words > 0;

// Why widen checks the whole subject: «Diesmal ganzes Fach» is offered only when it has enough tasks.
export type ScopeWay = { thin: boolean; widen: boolean };

type Item = ScopeItem & { subject: string };

export const scopeWays = <K extends string>(
  topics: readonly TopicLike[],
  subject: string,
  scope: PracticeScope,
  ways: Record<K, ScopeUse>,
  tasks: readonly Item[],
  words: readonly Item[],
): Record<K, ScopeWay> => {
  const count = (s: PracticeScope) => ({
    tasks: scopeItems(topics, subject, s, tasks, 'task').length,
    words: scopeItems(topics, subject, s, words, 'word').length,
  });
  const inside = count(scope);
  const whole = count(WHOLE_SUBJECT);
  const out = {} as Record<K, ScopeWay>;
  for (const k of Object.keys(ways) as K[]) {
    const thin = isNarrowed(scope) && !scopeEnough(ways[k], inside.tasks, inside.words);
    out[k] = { thin, widen: thin && scopeEnough(ways[k], whole.tasks, whole.words) };
  }
  return out;
};
