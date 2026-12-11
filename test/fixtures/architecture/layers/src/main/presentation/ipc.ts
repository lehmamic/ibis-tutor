import type { Mediator } from "../application/abstractions/Mediator.ts";
import { RenameGoalCommand, type RenameGoal } from "../application/goals/commands/RenameGoal.ts";
import type { GoalContract } from "../../shared/contracts/Goal.ts";
import type { GoalView } from "../../shared/views/GoalView.ts";
import type { Files } from "../infrastructure/Files.ts";
import type { Topic } from "../domain/Topic.ts";
import type { IGoalStore } from "../application/abstractions/IGoalStore.ts";

export const renameCommand = RenameGoalCommand;
export type Ipc = { mediator: Mediator; rename?: RenameGoal; goal?: GoalContract; view?: GoalView; files?: Files; topic?: Topic; store?: IGoalStore };
