// stepTopics.ts – The rules for the topics of a goal and its steps.
import type { Topic } from '../../../shared/views/topics.ts';
import { canonicalTopic, cleanTopicName, liveTopics, MAX_GOAL_TOPICS, sameName } from '../../../shared/views/topics.ts';
import { KidError } from '../../domain/KidError.ts';
import { RuleError } from '../../domain/RuleError.ts';

type GoalTopics = { topicIds?: string[] };

// The live topics of a subject among these ids, without doubles. Ids of other subjects or of removed topics drop out.
export const liveIds = (topics: Topic[], subject: string, ids: (string | undefined)[]): string[] => [
  ...new Set(
    ids
      .map((id) => canonicalTopic(topics, id))
      .filter((t): t is Topic => t?.subject === subject)
      .map((t) => t.id),
  ),
];

// The rule for a step's topic: it is one of its goal's topics (a merged id leads to the one that took over).
// A goal without topics has steps without topics: they practise the whole subject. Every writer of steps uses this.
// Both sides follow merges, so a goal that still holds an old id (a merge stopped halfway) keeps working.
export const stepTopicOf = (topics: Topic[], goal: GoalTopics, id: string | undefined): string | undefined => {
  const t = canonicalTopic(topics, id);
  return t && (goal.topicIds ?? []).some((g) => canonicalTopic(topics, g)?.id === t.id) ? t.id : undefined;
};

// The topics picked for a goal: every id must be a topic of its subject (a merged id leads to the one that took over).
export function goalTopics(topics: Topic[], subject: string, ids: string[]): string[] {
  const found = ids.map((id) => canonicalTopic(topics, id));
  const bad = ids.filter((_, i) => !found[i] || found[i]!.subject !== subject);
  if (bad.length)
    throw new RuleError(
      'Dieses Thema gibt es nicht mehr. Lade die Seite neu.',
      `Unknown topic ${bad.join(', ')} for subject ${subject}. Use topic ids of this subject from get_overview.`,
    );
  return [...new Set(found.map((t) => t!.id))].slice(0, MAX_GOAL_TOPICS);
}

// The kid may name new topics in the goal form. The first spelling of a name wins.
export const cleanNames = (names: unknown[] | undefined): string[] =>
  (names ?? [])
    .map((n) => cleanTopicName(n))
    .filter((n, i, all) => n && all.findIndex((m) => sameName(m, n)) === i)
    .slice(0, MAX_GOAL_TOPICS);

// The picked ids and the typed names: a name of a topic the subject has already counts as that topic, so the
// limit is checked on what the goal really gets. The names that are really new are made by `make`, after
// every check, so a goal never points to a topic that is not there.
export function withNames(
  topics: Topic[],
  subject: string,
  ids: string[],
  names: string[],
  make: (name: string) => Topic,
): { ids: string[]; made: { id: string; name: string }[] } {
  const live = liveTopics(topics).filter((t) => t.subject === subject);
  const known = names.map((n) => live.find((t) => sameName(t.name, n))?.id);
  const fresh = names.filter((_, i) => !known[i]);
  const all = [...new Set([...ids, ...known.filter((id): id is string => !!id)])];
  if (all.length + fresh.length > MAX_GOAL_TOPICS)
    throw new KidError(`Ein Ziel hat höchstens ${MAX_GOAL_TOPICS} Themen.`);
  const made: { id: string; name: string }[] = [];
  for (const name of fresh) {
    const t = make(name);
    all.push(t.id);
    made.push({ id: t.id, name: t.name });
  }
  return { ids: all, made };
}
