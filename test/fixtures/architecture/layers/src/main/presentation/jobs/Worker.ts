import type { IGoalStore } from "../../application/abstractions/IGoalStore.ts";
import type { Mediator } from "../../application/abstractions/Mediator.ts";
import { RenameGoalCommand } from "../../application/goals/commands/RenameGoal.ts";
import { now } from "../../domain/Clock.ts";
import type { Files } from "../../infrastructure/Files.ts";

export const work = (mediator: Mediator, store: IGoalStore, files?: Files) => [mediator.send(RenameGoalCommand), store, now(), files];
