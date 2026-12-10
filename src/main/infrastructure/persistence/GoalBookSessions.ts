// GoalBookSessions.ts – The unit of work part of a goal repository (AggregateSessions). Where the files live is up
// to the subclass.
import type { IGoalRepository } from '../../application/abstractions/IGoalRepository.ts';
import { GoalBook, type GoalFiles } from '../../domain/goals/GoalBook.ts';
import { AggregateSessions } from './AggregateSessions.ts';

export type GoalFileName = keyof GoalFiles;

export abstract class GoalBookSessions extends AggregateSessions<GoalFiles, GoalBook> implements IGoalRepository {
  protected readonly fileNames: readonly GoalFileName[] = ['appointments', 'goals', 'plan']; // an appointment before the goal that points to it

  protected restore(kidId: string, files: GoalFiles): GoalBook {
    return GoalBook.restore(kidId, files);
  }
}
