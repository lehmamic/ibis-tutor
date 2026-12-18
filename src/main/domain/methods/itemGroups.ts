import type { Direction } from '../languages/types.ts';
import { canonical } from '../topics/Topic.ts';
import type { TopicProps } from '../topics/types.ts';
import { directionItemId } from './direction.ts';
import type { LearningMethod } from './LearningMethod.ts';
import type { MethodToolbox } from './MethodToolbox.ts';
import type { LearningItem } from './types.ts';

export type TopicItems = { topic?: TopicProps; method: LearningMethod; items: LearningItem[] };
export type MethodItems = { method: LearningMethod; items: LearningItem[] };

export const itemIdOf = (x: { wordId?: string; direction?: Direction; taskId?: string }): string | undefined =>
  x.wordId ? directionItemId(x.wordId, x.direction) : x.taskId;

export function byTopic(
  items: readonly LearningItem[],
  topics: readonly TopicProps[],
  toolbox: MethodToolbox,
): TopicItems[] {
  const groups = new Map<string | undefined, TopicItems>();
  for (const item of items) {
    const topic = canonical(topics, item.topicId);
    const group = groups.get(topic?.id) ?? { topic, method: toolbox.ofTopic(topic), items: [] };
    group.items.push(item);
    groups.set(topic?.id, group);
  }
  return [...groups.values()];
}

export function byMethod(
  items: readonly LearningItem[],
  topics: readonly TopicProps[],
  toolbox: MethodToolbox,
): MethodItems[] {
  const groups = new Map<string, MethodItems>();
  for (const item of items) {
    const method = toolbox.ofTopic(canonical(topics, item.topicId));
    const group = groups.get(method.id) ?? { method, items: [] };
    group.items.push(item);
    groups.set(method.id, group);
  }
  return [...groups.values()];
}
