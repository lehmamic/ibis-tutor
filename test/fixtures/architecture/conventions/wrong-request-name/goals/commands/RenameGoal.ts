import { z } from "zod";
import { defineCommand, type RequestHandler } from "../../../../../../../src/main/application/abstractions/Mediator.ts";

export const RenameGoalCommand = defineCommand()("RenameTopic", z.object({ goalId: z.string(), name: z.string() }));
type Input = z.infer<typeof RenameGoalCommand.schema>;

export class RenameGoalCommandHandler implements RequestHandler<Input, void> {
  async handle(_input: Input): Promise<void> {}
}
