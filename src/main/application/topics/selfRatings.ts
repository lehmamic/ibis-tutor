import type { ItemStates } from '../../domain/methods/types.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import type { SelfRatingLevel, TopicProps } from '../../domain/topics/types.ts';

type Item = { id: string; topicId?: string };

export const SELF_RATING_NAMES: Readonly<Record<SelfRatingLevel, string>> = {
  known: 'kann ich',
  unsure: 'unsicher',
  new: 'neu',
};

// Why answers end the self-rating: once there are answers they show what the kid can, the rating is only compared.
export function answeredTopicIds(
  topics: readonly TopicProps[],
  items: readonly Item[],
  states: ItemStates,
): Set<string> {
  const answered = new Set<string>();
  for (const item of items) {
    const topic = canonical(topics, item.topicId);
    if (topic && states[item.id]) answered.add(topic.id);
  }
  return answered;
}
