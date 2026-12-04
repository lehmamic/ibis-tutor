// topics.ts – Finding the topic an id stands for.
//
// A merged topic is not deleted: it stays in topics.json with mergedInto, the id of the topic it went into.
// So an id that something still holds (a running job, an open practice, a saved session) never points
// into nothing: it leads to the topic that took over. Everything that compares topics uses these helpers.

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

// What practising covers (the scope): a plan step's own topic; a step without one, the topics of its goal
// (goal.topicIds: "practice and sheets for it stay inside them"); else the whole subject. The one rule for
// practising alone, with Ibis and on paper, for steps and for free sheets of a goal.
export const practiceScope = (step: { topicId?: string } | undefined, goal: { topicIds?: string[] } | undefined): string[] =>
  step?.topicId ? [step.topicId] : goal?.topicIds ?? [];

// The tasks or words of a scope, when there are at least `min` of them; else the whole subject, so a scope without
// enough content never leaves the kid stuck. topicIds: the live topics really used (none = the whole subject).
// Only `min` differs between the ways to practise (a sheet needs more tasks than a practice).
export function scopePool<T extends { subject: string; topicId?: string }>(topics: TopicLike[], subject: string, scope: string[], all: T[], min = 1): { items: T[]; topicIds: string[] } {
  const ofSubject = all.filter((x) => x.subject === subject);
  const ids = new Set(scope.map((id) => canonicalTopic(topics, id)?.id).filter((id): id is string => !!id));
  const inScope = ids.size ? ofSubject.filter((x) => ids.has(canonicalTopic(topics, x.topicId)?.id ?? "")) : [];
  return ids.size && inScope.length >= min ? { items: inScope, topicIds: [...ids] } : { items: ofSubject, topicIds: [] };
}

// The topics that are not merged into another one: the ones the kid sees.
export const liveTopics = <T extends TopicLike>(topics: T[]): T[] => topics.filter((t) => !t.mergedInto);

// Do two topic ids stand for the same live topic?
export const sameTopic = (topics: TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonicalTopic(topics, a);
  return !!x && x.id === canonicalTopic(topics, b)?.id;
};
