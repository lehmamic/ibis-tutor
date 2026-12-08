// SetTopicStatus.ts – The kid marks a topic as done (Ibis takes it only for repeating) or current again.
import { z } from "zod";
import { KidError } from "../../../domain/KidError.ts";
import type { TopicProps } from "../../../domain/topics/types.ts";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { kidId, oneOf, text } from "../../goals/schemas.ts";
import { checkTopicId } from "../topicId.ts";
import type { TopicDeps } from "../TopicDeps.ts";

const schema = z.object({ kidId, topicId: text(60), status: oneOf(["active", "done"]) });
type Input = z.output<typeof schema>;

export const SetTopicStatusCommand = defineCommand<TopicProps>()("SetTopicStatus", schema, { contentLock: () => true });

export class SetTopicStatusCommandHandler implements RequestHandler<Input, TopicProps> {
  private readonly deps: Pick<TopicDeps, "topics">;

  constructor(deps: Pick<TopicDeps, "topics">) {
    this.deps = deps;
  }

  async handle({ kidId, topicId, status }: Input): Promise<TopicProps> {
    if (!status) throw new KidError("Ein Thema ist «aktuell» oder «abgeschlossen».");
    const book = await this.deps.topics.load(kidId);
    return { ...book.setStatus(checkTopicId(topicId), status).state };
  }
}
