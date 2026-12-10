import { liveScope } from '../../domain/topics/scope.ts';

type NamedTopic = { id: string; name: string; mergedInto?: string };

export function scopeText(
  topics: readonly NamedTopic[],
  goals: readonly { id: string; title: string }[],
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
