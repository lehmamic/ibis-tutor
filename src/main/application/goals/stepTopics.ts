import { MAX_GOAL_TOPICS } from '../../../shared/contracts/inputs.ts';
import { KidError } from '../../domain/KidError.ts';
import { RuleError } from '../../domain/RuleError.ts';
import { liveTopics } from '../../domain/topics/scope.ts';
import { canonical, cleanName, sameName } from '../../domain/topics/Topic.ts';
import type { TopicProps } from '../../domain/topics/types.ts';

type GoalTopics = { topicIds?: string[] };

export const liveIds = (topics: TopicProps[], subject: string, ids: (string | undefined)[]): string[] => [
  ...new Set(
    ids
      .map((id) => canonical(topics, id))
      .filter((t): t is TopicProps => t?.subject === subject)
      .map((t) => t.id),
  ),
];

// Why both sides follow merges: a goal that still holds an old id (a merge stopped halfway) keeps working.
export const stepTopicOf = (topics: TopicProps[], goal: GoalTopics, id: string | undefined): string | undefined => {
  const t = canonical(topics, id);
  return t && (goal.topicIds ?? []).some((g) => canonical(topics, g)?.id === t.id) ? t.id : undefined;
};

export function goalTopics(topics: TopicProps[], subject: string, ids: string[]): string[] {
  const found = ids.map((id) => canonical(topics, id));
  const bad = ids.filter((_, i) => !found[i] || found[i]!.subject !== subject);
  if (bad.length)
    throw new RuleError(
      'Dieses Thema gibt es nicht mehr. Lade die Seite neu.',
      `Unknown topic ${bad.join(', ')} for subject ${subject}. Use topic ids of this subject from get_overview.`,
    );
  return [...new Set(found.map((t) => t!.id))].slice(0, MAX_GOAL_TOPICS);
}

export const cleanNames = (names: unknown[] | undefined): string[] =>
  (names ?? [])
    .map((n) => cleanName(n))
    .filter((n, i, all) => n && all.findIndex((m) => sameName(m, n)) === i)
    .slice(0, MAX_GOAL_TOPICS);

// Why `make` runs last: a goal that fails a check must not leave new topics behind.
export function withNames(
  topics: TopicProps[],
  subject: string,
  ids: string[],
  names: string[],
  make: (name: string) => TopicProps,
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
