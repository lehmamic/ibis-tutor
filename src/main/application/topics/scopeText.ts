import { liveScope } from '../../domain/topics/scope.ts';
import type { GoalScope, ResolvedLimit } from '../../domain/topics/types.ts';

type NamedTopic = { id: string; name: string; mergedInto?: string };

const limitText = (limit: ResolvedLimit, words: string | undefined): string =>
  [
    words ? `limit "${words}":` : 'limit:',
    limit.kinds && `only ${limit.kinds.join(' and ')}`,
    limit.materialIds && `material ${limit.materialIds.join(', ')}`,
    limit.tags && `tags ${limit.tags.map((t) => `"${t}"`).join(', ')}`,
  ]
    .filter(Boolean)
    .join(' ');

export function scopeText(
  topics: readonly NamedTopic[],
  goals: readonly { id: string; title: string; scope?: GoalScope }[],
  p: { goalId?: string; topicId?: string; topicIds?: string[]; limit?: ResolvedLimit; limitOf?: string },
): string {
  const ids = liveScope(topics, p.topicIds ?? (p.topicId ? [p.topicId] : []));
  const goal = p.goalId ? goals.find((g) => g.id === p.goalId) : undefined;
  const limitWords = goals.find((g) => g.id === (p.goalId ?? p.limitOf))?.scope?.limit?.text;
  return [
    goal && `goal "${goal.title}"`,
    ids.length && `topics ${ids.map((id) => `"${topics.find((t) => t.id === id)?.name}"`).join(', ')}`,
    p.limit && limitText(p.limit, limitWords),
  ]
    .filter(Boolean)
    .join(', ');
}
