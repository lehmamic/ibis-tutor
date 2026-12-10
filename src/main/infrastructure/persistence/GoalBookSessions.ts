import type { IGoalRepository } from '../../application/abstractions/IGoalRepository.ts';
import { GoalBook, type GoalFiles } from '../../domain/goals/GoalBook.ts';
import { AggregateSessions } from './AggregateSessions.ts';

export type GoalFileName = keyof GoalFiles;

export abstract class GoalBookSessions extends AggregateSessions<GoalFiles, GoalBook> implements IGoalRepository {
  // Why this order: an appointment is written before the goal that points to it.
  protected readonly fileNames: readonly GoalFileName[] = ['appointments', 'goals', 'plan'];

  protected restore(kidId: string, files: GoalFiles): GoalBook {
    return GoalBook.restore(kidId, files);
  }
}
