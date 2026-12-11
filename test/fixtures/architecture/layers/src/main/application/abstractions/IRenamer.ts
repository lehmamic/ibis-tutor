import type { RenameGoal } from "../goals/commands/RenameGoal.ts";

export interface IRenamer {
  rename(goal: RenameGoal): Promise<void>;
}
