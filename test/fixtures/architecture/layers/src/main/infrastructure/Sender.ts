import type { IGoalStore } from "../application/abstractions/IGoalStore.ts";
import type { RenameGoal } from "../application/goals/commands/RenameGoal.ts";

type Bus = { send(request: unknown, input: unknown): Promise<unknown> };

export const report = (mediator: Bus, bus: Bus, store?: IGoalStore, input?: RenameGoal) => [
  mediator.send(null, input),
  bus.send(RenameGoalCommand, {}),
  // mediator.send in a comment is fine
  "mediator.send in a string is fine",
  store,
];

declare const RenameGoalCommand: unknown;
