import { register } from "../../application/behaviors/createMediator.ts";
import { RenameGoalCommand, RenameGoalCommandHandler } from "../../application/goals/commands/RenameGoal.ts";

export const goalHandlers = () => [register(RenameGoalCommand), new RenameGoalCommandHandler()];
