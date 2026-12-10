// jobs.ts – The job entry points as the tests use them: the runner of the composition root (with the real Claude
// runner, so a fake "claude" on PATH answers), the inbox, and DecideJob sent like the window sends it, with the
// parents' lock open.
import { DecideJobCommand } from '../../src/main/application/jobs/commands/DecideJob.ts';
import { parentsLock } from '../../src/main/infrastructure/auth/ParentsLock.ts';
import { jobRunner, mediatorFor } from '../../src/main/presentation/compositionRoot.ts';

export { inbox } from '../../src/main/infrastructure/jobs/JsonJobRepository.ts';
export { materialTime, PAGE_TIME_MS } from '../../src/main/infrastructure/jobs/pdfPages.ts';
export { addMaterialText, checkExercises, makeExercises, readMaterial, retryJob } from './material.ts';

export const resumeJobs = (notify: (kidId: string) => void) => jobRunner().resumeJobs(notify);
export const approveWaiting = (notify: () => void) => jobRunner().approveWaiting(notify);
export const busyJobs = () => jobRunner().busyJobs();

export function decide(
  kidId: string,
  jobId: string,
  approve: boolean,
  newSubject?: { name: string; color: string },
): Promise<boolean> {
  parentsLock.unlock();
  return mediatorFor('kid').send(DecideJobCommand, { kidId, jobId, approve, newSubject });
}
