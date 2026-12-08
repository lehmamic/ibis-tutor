// MergeTopics.ts – The kid merges a topic into another one of the same subject. The old topic stays as a pointer;
// words, tasks, jobs, goals and plan steps follow TopicMerged (reactions/), so the files stay tidy.
import { z } from "zod";
import type { TopicProps } from "../../../domain/topics/types.ts";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { kidId, text } from "../../goals/schemas.ts";
import { checkTopicId } from "../topicId.ts";
import type { TopicDeps } from "../TopicDeps.ts";

const schema = z.object({ kidId, topicId: text(60), intoId: text(60) });
type Input = z.output<typeof schema>;

// The topics the ids led to (an id may have been merged before).
export type MergedTopics = { from: TopicProps; into: TopicProps };

export const MergeTopicsCommand = defineCommand<MergedTopics>()("MergeTopics", schema, { contentLock: () => true });

export class MergeTopicsCommandHandler implements RequestHandler<Input, MergedTopics> {
  private readonly deps: Pick<TopicDeps, "topics">;

  constructor(deps: Pick<TopicDeps, "topics">) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, intoId }: Input): Promise<MergedTopics> {
    const book = await this.deps.topics.load(kidId);
    const { from, into } = book.merge(checkTopicId(topicId), checkTopicId(intoId));
    return { from: { ...from.state }, into: { ...into.state } };
  }
}
