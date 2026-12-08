// IGoalRepository.ts – The goals, plan steps and appointments of a kid, as one GoalBook.
import type { GoalBook } from "../../domain/goals/GoalBook.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface IGoalRepository extends IUnitOfWorkParticipant {
  // For a command, inside its unit of work: the same book every time, saved when the command succeeds.
  load(kidId: string): Promise<GoalBook>;
  // For a query: a fresh copy, never saved.
  read(kidId: string): Promise<GoalBook>;
}
