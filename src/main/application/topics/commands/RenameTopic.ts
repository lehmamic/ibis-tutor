// RenameTopic.ts – The kid renames a topic. The name must be new among the live topics of its subject.
import { z } from "zod";
import type { TopicProps } from "../../../domain/topics/types.ts";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { kidId, text } from "../../goals/schemas.ts";
import { checkTopicId } from "../topicId.ts";
import type { TopicDeps } from "../TopicDeps.ts";

const schema = z.object({ kidId, topicId: text(60), name: text(40) });
type Input = z.output<typeof schema>;

export const RenameTopicCommand = defineCommand<TopicProps>()("RenameTopic", schema, { contentLock: () => true });

export class RenameTopicCommandHandler implements RequestHandler<Input, TopicProps> {
  private readonly deps: Pick<TopicDeps, "topics">;

  constructor(deps: Pick<TopicDeps, "topics">) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, name }: Input): Promise<TopicProps> {
    const book = await this.deps.topics.load(kidId);
    return { ...book.rename(checkTopicId(topicId), name).state };
  }
}
