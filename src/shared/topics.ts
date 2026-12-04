// topics.ts – Finding the topic an id stands for.
//
// A merged topic is not deleted: it stays in topics.json with mergedInto, the id of the topic it went into.
// So an id that something still holds (a running job, an open practice, a saved session) never points
// into nothing: it leads to the topic that took over. Everything that compares topics uses these helpers.

import { MIN_SHEET_TASKS } from "./worksheet.ts";

type TopicLike = { id: string; mergedInto?: string };

// A learning goal is about at most this many topics (goals.ts checks it, the goal form stops there).
export const MAX_GOAL_TOPICS = 10;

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

// The topic of a worksheet: the one it was made with, else the one all its tasks come from (sheets from older
// versions). The one rule for the topic page, the subject page, the session and the step a returned sheet does.
export const sheetTopic = <T extends TopicLike>(topics: T[], sheet: { topicId?: string; tasks: { topicId?: string }[] }): T | undefined =>
  sheet.topicId ? canonicalTopic(topics, sheet.topicId) : oneTopic(topics, sheet.tasks.map((t) => t.topicId));

// The scope ("Lernbereich"): what practising covers. A plan step's own topic; a step without one, the topics of its
// goal; a goal without topics, the whole subject (an empty scope). The free lines of a goal (Goal.topics) are notes
// and never decide anything. Every way to practise (with Ibis, alone, on paper), which tasks a sheet may have, and
// which step a returned sheet does, asks the scope. It is never widened by itself: a scope with too little content
// says so, and the kid (or Ibis, when the kid asks) chooses the whole subject for this once.
export const practiceScope = (step: { topicId?: string } | undefined, goal: { topicIds?: string[] } | undefined): string[] =>
  step?.topicId ? [step.topicId] : goal?.topicIds ?? [];

// The live topics of a scope (merged ids lead on, gone ones drop out). [] is the whole subject.
export const liveScope = (topics: TopicLike[], scope: string[]): string[] =>
  [...new Set(scope.map((id) => canonicalTopic(topics, id)?.id).filter((id): id is string => !!id))];

// Is a task or word of this topic inside the scope? (The whole subject: everything.)
export const inScope = (topics: TopicLike[], scope: string[], topicId: string | undefined): boolean => {
  const live = liveScope(topics, scope);
  return !live.length || live.includes(canonicalTopic(topics, topicId)?.id ?? "");
};

// The tasks or words of a subject inside a scope.
export const scopeItems = <T extends { subject: string; topicId?: string }>(topics: TopicLike[], subject: string, scope: string[], all: T[]): T[] =>
  all.filter((x) => x.subject === subject && inScope(topics, scope, x.topicId));

// A goal's levels (Goal.topicLevels), keyed by topic id; a key of a merged topic counts for the one it went into
// (a level given to that one wins). Keys that are no topic id (the free lines of an older goal) stay as they are.
// Every reader asks this, like liveScope for topicIds, so a merge that stopped halfway never loses a level.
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
// one word, practising on screen (also a practice test) one task or word.
export type ScopeUse = "sheet" | "screen" | "flashcards";
export const scopeEnough = (use: ScopeUse, tasks: number, words: number): boolean =>
  use === "sheet" ? tasks >= MIN_SHEET_TASKS : use === "flashcards" ? words > 0 : tasks + words > 0;

// The topics that are not merged into another one: the ones the kid sees.
export const liveTopics = <T extends TopicLike>(topics: T[]): T[] => topics.filter((t) => !t.mergedInto);

// Do two topic ids stand for the same live topic?
export const sameTopic = (topics: TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonicalTopic(topics, a);
  return !!x && x.id === canonicalTopic(topics, b)?.id;
};
