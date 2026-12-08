import { z } from "zod";
import { defineCommand } from "../../../../../../../src/main/application/abstractions/Mediator.ts";

export const RenameCommand = defineCommand()("RenameGoal", z.object({ goalId: z.string() }));

export class RenameCommandHandler {
  async handle(): Promise<void> {}
}
