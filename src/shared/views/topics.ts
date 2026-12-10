// topics.ts – Finding the topic an id stands for.
//
// A merged topic is not deleted: it stays in topics.json with mergedInto, the id of the topic it went into.
// So an id that something still holds (a running job, an open practice, a saved session) never points
// into nothing: it leads to the topic that took over. Everything that compares topics uses these helpers.

import type { SubjectId } from './kids.ts';

// A topic of a subject, e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch (topics.json).
// Material, words and exercises belong to one topic (topicId), so Ibis only reads what fits.
// The short tags inside a topic ("Stellenwerte", "Runden") stay in Task.topic and MaterialEntry.topics.
// "done": finished in school, only used for repeating.
export type TopicStatus = 'active' | 'done';

export type Topic = {
  id: string;
  subject: SubjectId;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean; // made when material was approved (Claude suggested the name)
  mergedInto?: string; // merged into this topic: kept only so old ids lead there (see shared/topics.ts)
};

// A worksheet has this many tasks at least (worksheets.ts checks it; the step card says when a scope has fewer).
export const MIN_SHEET_TASKS = 4;

type TopicLike = { id: string; mergedInto?: string; subject?: string };

// A learning goal is about at most this many topics (goals.ts checks it, the goal form stops there).
export const MAX_GOAL_TOPICS = 10;

// Two names of a subject or topic are the same when they differ only in capitals or accents («unité» = «Unite»).
// The one rule for every place that matches a typed name: making a topic, the goal form, the material approval.
export const sameName = (a: string, b: string): boolean => a.localeCompare(b, 'de', { sensitivity: 'base' }) === 0;

// A topic name as it is saved: one line, single spaces, at most 40 characters.
export const cleanTopicName = (name: unknown): string =>
  String(name ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

// The live topic for an id (following merges), or undefined when there is none.
export function canonicalTopic<T extends TopicLike>(topics: T[], id: string | undefined): T | undefined {
  let topic = id ? topics.find((t) => t.id === id) : undefined;
  for (let hops = 0; topic?.mergedInto && hops < 50; hops++) topic = topics.find((t) => t.id === topic!.mergedInto); // 50: never loop on a broken file
  return topic && !topic.mergedInto ? topic : undefined;
}

// The one live topic all these ids stand for; none when they are of several topics or one has no topic.
// (A sheet whose tasks all come from one topic is a sheet of that topic, see worksheets.ts.)
export function oneTopic<T extends TopicLike>(topics: T[], ids: (string | undefined)[]): T | undefined {
  const found = new Set(ids.map((id) => canonicalTopic(topics, id)));
  return found.size === 1 ? [...found][0] : undefined;
}

// The topics of a worksheet's tasks, as they are now. The tasks on a sheet are copies made when it was printed;
// their task in tasks.json is the truth (material moved to another topic since takes its tasks along). A variant
// "<id>~w<n>" is of its base. Only a task that is gone keeps the topic of its copy.
type SheetLike = { topicId?: string; tasks: { id: string; topicId?: string }[] };
export const sheetTaskTopics = (
  sheet: SheetLike,
  tasks: { id: string; topicId?: string }[],
): (string | undefined)[] => {
  const now = new Map(tasks.map((t) => [t.id, t]));
  return sheet.tasks.map((t) => {
    const base = now.get(t.id.replace(/~w\d+$/, ''));
    return base ? base.topicId : t.topicId;
  });
};

// The topic of a worksheet: the one all its tasks come from now (sheetTaskTopics); a sheet whose tasks are all
// gone, the one it was made with. The one rule for the topic page, the subject page, the session and Ibis.
export const sheetTopic = <T extends TopicLike>(
  topics: T[],
  sheet: SheetLike,
  tasks: { id: string; topicId?: string }[],
): T | undefined => {
  const ids = sheetTaskTopics(sheet, tasks);
  const gone = sheet.tasks.every((t) => !tasks.some((x) => x.id === t.id.replace(/~w\d+$/, '')));
  return gone ? canonicalTopic(topics, sheet.topicId) : oneTopic(topics, ids);
};

// The scope ("Lernbereich"): what practising covers. A plan step's own topic; a step without one, the topics of its
// goal; a goal without topics, the whole subject (an empty scope). The free lines of a goal (Goal.topics) are notes
// and never decide anything. Every way to practise (with Ibis, alone, on paper), which tasks a sheet may have, and
// which step a returned sheet does, asks the scope. It is never widened by itself: a scope with too little content
// says so, and the kid (or Ibis, when the kid asks) chooses the whole subject for this once.
// Live ids: a merged id leads on. A step whose topic is gone falls back to its goal's topics (never the whole subject
// by accident). Every reader asks this one function: the step card, the practice page, the start, sheets, Ibis.
// Only topics of the goal's (or step's) subject count, as in the goal form (a goal never practises another subject).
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

// The live topics of a scope (merged ids lead on, gone ones drop out). [] is the whole subject.
export const liveScope = (topics: TopicLike[], scope: string[]): string[] => [
  ...new Set(scope.map((id) => canonicalTopic(topics, id)?.id).filter((id): id is string => !!id)),
];

// Is a task or word of this topic inside the scope? (The whole subject: everything.)
export const inScope = (topics: TopicLike[], scope: string[], topicId: string | undefined): boolean => {
  const live = liveScope(topics, scope);
  return !live.length || live.includes(canonicalTopic(topics, topicId)?.id ?? '');
};

// The tasks or words of a subject inside a scope.
export const scopeItems = <T extends { subject: string; topicId?: string }>(
  topics: TopicLike[],
  subject: string,
  scope: string[],
  all: T[],
): T[] => all.filter((x) => x.subject === subject && inScope(topics, scope, x.topicId));

// A goal's levels (Goal.topicLevels) for the topics it is about now: its live topic ids (a level kept under a merged
// id counts for the topic it went into), or the free lines of an older goal. A level of a topic the goal no longer
// has is left out. Every reader asks this (the form, the overview for Ibis, saving), so no stale level shows.
export const goalLevels = <L>(
  topics: TopicLike[],
  goal: { topicIds?: string[]; topics?: string[]; topicLevels?: Record<string, L> },
): Record<string, L> => {
  const keys = goal.topicIds?.length ? liveScope(topics, goal.topicIds) : (goal.topics ?? []);
  const live = liveLevels(topics, goal.topicLevels);
  return Object.fromEntries(keys.filter((k) => k in live).map((k) => [k, live[k]]));
};

// The keys of the levels, following merges (a level given to the topic merged into wins).
export const liveLevels = <L>(topics: TopicLike[], levels: Record<string, L> | undefined): Record<string, L> => {
  const out: Record<string, L> = {};
  for (const [key, level] of Object.entries(levels ?? {})) {
    const live = topics.some((t) => t.id === key) ? canonicalTopic(topics, key)?.id : key;
    if (live && (live === key || !(live in (levels ?? {})))) out[live] = level;
  }
  return out;
};

// Is there enough in a scope for this use? The one rule for the step card (which says when a scope is too thin),
// the practice start (host.ts) and the sheet (worksheets.ts): a sheet needs MIN_SHEET_TASKS tasks, the flashcards
// one word, a mixed round alone one task, practising on screen (also a practice test) one task or word.
export type ScopeUse = 'sheet' | 'screen' | 'flashcards' | 'mixed';
export const scopeEnough = (use: ScopeUse, tasks: number, words: number): boolean =>
  use === 'sheet'
    ? tasks >= MIN_SHEET_TASKS
    : use === 'flashcards'
      ? words > 0
      : use === 'mixed'
        ? tasks > 0
        : tasks + words > 0;

// For each way a page offers (named by the page): is there too little in the scope (thin), and would the whole
// subject have enough (widen: only then «Diesmal ganzes Fach» is offered, never a click that fails anyway)?
// The one rule for the step card, the goal card and the practice page. An empty scope is the whole subject already.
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

// The topics that are not merged into another one: the ones the kid sees.
export const liveTopics = <T extends TopicLike>(topics: T[]): T[] => topics.filter((t) => !t.mergedInto);

// Do two topic ids stand for the same live topic?
export const sameTopic = (topics: TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonicalTopic(topics, a);
  return !!x && x.id === canonicalTopic(topics, b)?.id;
};

// ---------- A practice start (PracticeStart) and where it practises ----------
// Every place that names a practice uses these, so a step, a goal, a topic and the whole subject never get mixed up.
export type StartLike = { subjectId?: string; stepId?: string; goalId?: string; topicId?: string };
// The practice page for the same scope (#practice/<subject>/<step, topic or goal>): to go on without Ibis.
// The order is the one of the start (host.ts): a step, else a topic (also one topic for a goal), else a goal.
export const practicePage = (start: StartLike, subjectId: string): string =>
  'practice/' +
  subjectId +
  (start.stepId ? '/' + start.stepId : start.topicId ? '/' + start.topicId : start.goalId ? '/' + start.goalId : '');
// The start that repeats a practice: the one it was started with, else what an older version saved.
export const repeatStart = (
  p: StartLike & { topicIds?: string[]; again?: StartLike & { wholeSubject?: boolean } },
): StartLike & { wholeSubject?: boolean } => {
  if (p.again) return p.again;
  const topicId = p.topicId ?? (p.topicIds?.length === 1 ? p.topicIds[0] : undefined); // a view has one topicId, a saved practice topicIds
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

// What a practice covered, in words for Ibis: its goal and topics by name ("" is the whole subject). The one way
// every message names a practice (the start, the end, the last sessions, a practice done alone), so Ibis never
// gets a bare id or a scope that differs from what was practised.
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
