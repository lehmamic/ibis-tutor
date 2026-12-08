// JsonGoalRepository.ts – Goals, plan steps and appointments in the kid's folder: goals.json, plan.json and
// appointments.json, each written atomically (storage.ts).
import { readKidFile, writeKidFile } from "../../storage.ts";
import type { GoalFiles } from "../../domain/goals/GoalBook.ts";
import { GoalBookSessions, type GoalFileName } from "./GoalBookSessions.ts";

const FILE_NAMES = { goals: "goals.json", plan: "plan.json", appointments: "appointments.json" } as const;

export class JsonGoalRepository extends GoalBookSessions {
  protected async readFiles(kidId: string): Promise<GoalFiles> {
    const [goals, plan, appointments] = await Promise.all([
      readKidFile(kidId, "goals.json", []),
      readKidFile(kidId, "plan.json", []),
      readKidFile(kidId, "appointments.json", []),
    ]);
    return { goals, plan, appointments };
  }

  protected writeFile<N extends GoalFileName>(kidId: string, name: N, content: GoalFiles[N]): Promise<void> {
    return writeKidFile(kidId, FILE_NAMES[name], content as never);
  }
}
