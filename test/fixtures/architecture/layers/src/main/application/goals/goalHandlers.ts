import { register } from "../behaviors/createMediator.ts";
import { RenameGoalCommand } from "./commands/RenameGoal.ts";

export const goalHandlers = () => [register(RenameGoalCommand)];
