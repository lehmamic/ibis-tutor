import { RenameGoalCommandHandler as Handler } from "../application/goals/commands/RenameGoal.ts";
import * as rename from "../application/goals/commands/RenameGoal.ts";
import DefaultHandler from "../application/goals/commands/RenameGoal.ts";
import { default as AliasedHandler } from "../application/goals/commands/RenameGoal.ts";

export const skipBehaviors = () => [new Handler(), rename, new DefaultHandler(), new AliasedHandler()];
