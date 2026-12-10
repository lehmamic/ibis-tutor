import type { SubjectId } from './kids.ts';

export type TopicStatus = 'active' | 'done';

export type Topic = {
  id: string;
  subject: SubjectId;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean;
  // Why kept: an id a job, practice or session still holds must lead to the topic that took over, never into nothing.
  mergedInto?: string;
};

export const MIN_SHEET_TASKS = 4;

type TopicLike = { id: string; mergedInto?: string; subject?: string };

export const MAX_GOAL_TOPICS = 10;

export const sameName = (a: string, b: string): boolean => a.localeCompare(b, 'de', { sensitivity: 'base' }) === 0;

const MAX_TOPIC_NAME_LENGTH = 40;
export const cleanTopicName = (name: unknown): string =>
  String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TOPIC_NAME_LENGTH);

// Why a limit: a broken file with a merge cycle must never loop forever.
const MAX_MERGE_HOPS = 50;

export function canonicalTopic<T extends TopicLike>(topics: T[], id: string | undefined): T | undefined {
  let topic = id ? topics.find((t) => t.id === id) : undefined;
  for (let hops = 0; topic?.mergedInto && hops < MAX_MERGE_HOPS; hops++)
    topic = topics.find((t) => t.id === topic!.mergedInto);
  return topic && !topic.mergedInto ? topic : undefined;
}

export function oneTopic<T extends TopicLike>(topics: T[], ids: (string | undefined)[]): T | undefined {
  const found = new Set(ids.map((id) => canonicalTopic(topics, id)));
  return found.size === 1 ? [...found][0] : undefined;
}

const baseTaskId = (variantOrTaskId: string): string => variantOrTaskId.replace(/~w\d+$/, '');

type SheetLike = { topicId?: string; tasks: { id: string; topicId?: string }[] };
// Why: a sheet holds copies made at printing; tasks.json is the truth, since moved material takes its tasks along.
export const sheetTaskTopics = (
  sheet: SheetLike,
  tasks: { id: string; topicId?: string }[],
): (string | undefined)[] => {
  const now = new Map(tasks.map((t) => [t.id, t]));
  return sheet.tasks.map((t) => {
    const base = now.get(baseTaskId(t.id));
    return base ? base.topicId : t.topicId;
  });
};

export const sheetTopic = <T extends TopicLike>(
  topics: T[],
  sheet: SheetLike,
  tasks: { id: string; topicId?: string }[],
): T | undefined => {
  const ids = sheetTaskTopics(sheet, tasks);
  const gone = sheet.tasks.every((t) => !tasks.some((x) => x.id === baseTaskId(t.id)));
  return gone ? canonicalTopic(topics, sheet.topicId) : oneTopic(topics, ids);
};

// Why: a step whose topic is gone falls back to its goal's topics of this subject, never to the whole subject.
export const practiceScope = (
  topics: TopicLike[],
  step: { topicId?: string; subject?: string } | undefined,
  goal: { topicIds?: string[]; subject?: string } | undefined,
): string[] => {
  const of = (subject: string | undefined, ids: string[]) =>
    liveScope(topics, ids).filter((id) => !subject || topics.find((t) => t.id === id)?.subject === subject);
  const own = step?.topicId ? of(step.subject ?? goal?.subject, [step.topicId]) : [];
  return own.length ? own : of(goal?.subject, goal?.topicIds ?? []);
};

export const liveScope = (topics: TopicLike[], scope: string[]): string[] => [
  ...new Set(scope.map((id) => canonicalTopic(topics, id)?.id).filter((id): id is string => !!id)),
];

export const inScope = (topics: TopicLike[], scope: string[], topicId: string | undefined): boolean => {
  const live = liveScope(topics, scope);
  return !live.length || live.includes(canonicalTopic(topics, topicId)?.id ?? '');
};

export const scopeItems = <T extends { subject: string; topicId?: string }>(
  topics: TopicLike[],
  subject: string,
  scope: string[],
  all: T[],
): T[] => all.filter((x) => x.subject === subject && inScope(topics, scope, x.topicId));

export const goalLevels = <L>(
  topics: TopicLike[],
  goal: { topicIds?: string[]; topics?: string[]; topicLevels?: Record<string, L> },
): Record<string, L> => {
  const keys = goal.topicIds?.length ? liveScope(topics, goal.topicIds) : (goal.topics ?? []);
  const live = liveLevels(topics, goal.topicLevels);
  return Object.fromEntries(keys.filter((k) => k in live).map((k) => [k, live[k]]));
};

// Why: a level given to the topic merged into wins over one kept under a merged id.
export const liveLevels = <L>(topics: TopicLike[], levels: Record<string, L> | undefined): Record<string, L> => {
  const out: Record<string, L> = {};
  for (const [key, level] of Object.entries(levels ?? {})) {
    const live = topics.some((t) => t.id === key) ? canonicalTopic(topics, key)?.id : key;
    if (live && (live === key || !(live in (levels ?? {})))) out[live] = level;
  }
  return out;
};

export type ScopeUse = 'sheet' | 'screen' | 'flashcards' | 'mixed';
export const scopeEnough = (use: ScopeUse, tasks: number, words: number): boolean =>
  use === 'sheet'
    ? tasks >= MIN_SHEET_TASKS
    : use === 'flashcards'
      ? words > 0
      : use === 'mixed'
        ? tasks > 0
        : tasks + words > 0;

// Why widen checks the whole subject: «Diesmal ganzes Fach» is offered only when it has enough tasks.
export type ScopeWay = { thin: boolean; widen: boolean };
export const scopeWays = <K extends string>(
  topics: TopicLike[],
  subject: string,
  scope: string[],
  ways: Record<K, ScopeUse>,
  tasks: { subject: string; topicId?: string }[],
  words: { subject: string; topicId?: string }[],
): Record<K, ScopeWay> => {
  const n = (s: string[], all: { subject: string; topicId?: string }[]) => scopeItems(topics, subject, s, all).length;
  const out = {} as Record<K, ScopeWay>;
  for (const k of Object.keys(ways) as K[]) {
    const thin = scope.length > 0 && !scopeEnough(ways[k], n(scope, tasks), n(scope, words));
    out[k] = { thin, widen: thin && scopeEnough(ways[k], n([], tasks), n([], words)) };
  }
  return out;
};

export const liveTopics = <T extends TopicLike>(topics: T[]): T[] => topics.filter((t) => !t.mergedInto);

export const sameTopic = (topics: TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonicalTopic(topics, a);
  return !!x && x.id === canonicalTopic(topics, b)?.id;
};

export type StartLike = { subjectId?: string; stepId?: string; goalId?: string; topicId?: string };
// Why this order: it must match the start (host.ts): a step, else a topic (also one topic for a goal), else a goal.
export const practicePage = (start: StartLike, subjectId: string): string =>
  'practice/' +
  subjectId +
  (start.stepId ? '/' + start.stepId : start.topicId ? '/' + start.topicId : start.goalId ? '/' + start.goalId : '');
export const repeatStart = (
  p: StartLike & { topicIds?: string[]; again?: StartLike & { wholeSubject?: boolean } },
): StartLike & { wholeSubject?: boolean } => {
  if (p.again) return p.again;
  // Why both: older versions saved no `again`, and a saved practice has topicIds instead of a topicId.
  const topicId = p.topicId ?? (p.topicIds?.length === 1 ? p.topicIds[0] : undefined);
  return p.stepId
    ? { stepId: p.stepId }
    : topicId
      ? { topicId }
      : p.goalId
        ? { goalId: p.goalId }
        : p.subjectId
          ? { subjectId: p.subjectId }
          : {};
};

export function scopeText(
  topics: (TopicLike & { name: string })[],
  goals: { id: string; title: string }[],
  p: { goalId?: string; topicId?: string; topicIds?: string[] },
): string {
  const ids = liveScope(topics, p.topicIds ?? (p.topicId ? [p.topicId] : []));
  const goal = p.goalId ? goals.find((g) => g.id === p.goalId) : undefined;
  return [
    goal && `goal "${goal.title}"`,
    ids.length && `topics ${ids.map((id) => `"${topics.find((t) => t.id === id)?.name}"`).join(', ')}`,
  ]
    .filter(Boolean)
    .join(', ');
}
