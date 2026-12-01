// topics.ts – Finding the topic an id stands for.
//
// A merged topic is not deleted: it stays in topics.json with mergedInto, the id of the topic it went into.
// So an id that something still holds (a running job, an open practice, a saved session) never points
// into nothing: it leads to the topic that took over. Everything that compares topics uses these helpers.

type TopicLike = { id: string; mergedInto?: string };

// The live topic for an id (following merges), or undefined when there is none.
export function canonicalTopic<T extends TopicLike>(topics: T[], id: string | undefined): T | undefined {
  let topic = id ? topics.find((t) => t.id === id) : undefined;
  for (let hops = 0; topic?.mergedInto && hops < 50; hops++) topic = topics.find((t) => t.id === topic!.mergedInto); // 50: never loop on a broken file
  return topic && !topic.mergedInto ? topic : undefined;
}

// The topics that are not merged into another one: the ones the kid sees.
export const liveTopics = <T extends TopicLike>(topics: T[]): T[] => topics.filter((t) => !t.mergedInto);

// Do two topic ids stand for the same live topic?
export const sameTopic = (topics: TopicLike[], a: string | undefined, b: string | undefined): boolean => {
  const x = canonicalTopic(topics, a);
  return !!x && x.id === canonicalTopic(topics, b)?.id;
};
