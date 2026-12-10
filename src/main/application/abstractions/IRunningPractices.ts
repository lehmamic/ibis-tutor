import type { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeKind } from '../../domain/practice/types.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IRunningPractices extends IUnitOfWorkParticipant {
  // Why the file: a practice lives in memory; its file copy brings it back after a crash.
  load(kidId: string, kind: PracticeKind): Promise<Practice | null>;
  // Why apart from load: a rule that only looks must not mark the practice changed, so the command does not write it.
  peek(kidId: string, kind: PracticeKind): Promise<Practice | null>;
  start(practice: Practice): void;
}
