// MoveMaterial.ts – The kid moves one material (its job, words and exercises) to another topic of the same subject.
// A topic Ibis made that is empty now goes away, or into the new topic when a goal is about it (leaveTopic.ts).
import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../abstractions/Mediator.ts";
import { kidId, text } from "../../goals/schemas.ts";
import { moveMaterial } from "../moveMaterial.ts";
import type { TopicDeps } from "../TopicDeps.ts";

const schema = z.object({ kidId, materialId: text(60), topicId: text(60) });
type Input = z.output<typeof schema>;

export const MoveMaterialCommand = defineCommand()("MoveMaterial", schema, { contentLock: () => true });

export class MoveMaterialCommandHandler implements RequestHandler<Input, void> {
  private readonly deps: Pick<TopicDeps, "topics" | "goals" | "content">;

  constructor(deps: Pick<TopicDeps, "topics" | "goals" | "content">) {
    this.deps = deps;
  }

  async handle({ kidId, materialId, topicId }: Input): Promise<void> {
    const book = await this.deps.topics.load(kidId);
    await moveMaterial(this.deps.content, book, () => this.deps.goals.load(kidId), materialId, topicId);
  }
}
