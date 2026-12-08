import type { Files } from "../../../infrastructure/Files.ts";
import type { Topic } from "../../../domain/Topic.ts";
import type { App } from "electron";
import type { Stats } from "node:fs";

export type RenameGoal = { topic: Topic; files?: Files; app?: App; stats?: Stats };
export const RenameGoalCommand = { kind: "command", name: "RenameGoal" } as const;

export class RenameGoalCommandHandler {
  async handle(): Promise<void> {}
}
export default RenameGoalCommandHandler;
