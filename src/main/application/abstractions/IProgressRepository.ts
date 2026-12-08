// IProgressRepository.ts – The kid's progress (stars, streak, badges) in its profile, as one Progress.
import type { Progress, ProgressProps } from "../../domain/progress/Progress.ts";
import type { IUnitOfWorkParticipant } from "./IUnitOfWork.ts";

export interface IProgressRepository<P extends ProgressProps = ProgressProps> extends IUnitOfWorkParticipant {
  // Inside a command that takes the profile lock: the same progress every time, saved when the command succeeds.
  load(kidId: string): Promise<Progress<P>>;
}
