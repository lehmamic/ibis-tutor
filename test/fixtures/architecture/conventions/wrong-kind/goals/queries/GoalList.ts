import { z } from "zod";
import { defineCommand } from "../../../../../../../src/main/application/abstractions/Mediator.ts";

export const GoalListQuery = defineCommand()("GoalList", z.object({ kidId: z.string() }));

export class GoalListQueryHandler {
  async handle(): Promise<void> {}
}
