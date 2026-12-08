import { z } from "zod";
import { defineCommand } from "../../../../../../../src/main/application/abstractions/Mediator.ts";

export const RenameGoalCommand = defineCommand()("RenameGoal", z.object({ goalId: z.string() }));
