import type { Progress, ProgressProps } from '../../domain/progress/Progress.ts';
import type { IUnitOfWorkParticipant } from './IUnitOfWork.ts';

export interface IProgressRepository<P extends ProgressProps = ProgressProps> extends IUnitOfWorkParticipant {
  load(kidId: string): Promise<Progress<P>>;
}
