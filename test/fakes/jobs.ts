// jobs.ts – The job entry points as the tests use them: the runner of the composition root (with the real Claude
// runner, so a fake "claude" on PATH answers), the inbox, and DecideJob sent like the window sends it, with the
// parents' lock open.
import { DecideJobCommand } from "../../src/main/application/jobs/commands/DecideJob.ts";
import { parentsLock } from "../../src/main/infrastructure/auth/ParentsLock.ts";
import { jobRunner, mediatorFor } from "../../src/main/presentation/compositionRoot.ts";
import type { MaterialContext } from "../../src/shared/contracts/inputs.ts";

export { inbox } from "../../src/main/infrastructure/jobs/JsonJobRepository.ts";
export { checkExercises } from "../../src/main/infrastructure/jobs/JobRunner.ts";
export { PAGE_TIME_MS, materialTime } from "../../src/main/infrastructure/jobs/pdfPages.ts";

export const readMaterial = (kidId: string, files: string[], notify: () => void, context?: MaterialContext) => jobRunner().readMaterial(kidId, files, notify, context);
export const addMaterialText = (kidId: string, text: string, notify: () => void, context?: MaterialContext) => jobRunner().addMaterialText(kidId, text, notify, context);
export const makeExercises = (kidId: string, subjectId: string, notify: () => void, topicId: string) => jobRunner().makeExercises(kidId, subjectId, notify, topicId);
export const resumeJobs = (notify: (kidId: string) => void) => jobRunner().resumeJobs(notify);
export const approveWaiting = (notify: () => void) => jobRunner().approveWaiting(notify);
export const busyJobs = () => jobRunner().busyJobs();
export const retryJob = (kidId: string, jobId: string, notify: () => void) => jobRunner().retryJob(kidId, jobId, notify);
export const returnWorksheet = (kidId: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }, notify: () => void) => jobRunner().returnWorksheet(kidId, sheetId, file, notify);

export function decide(kidId: string, jobId: string, approve: boolean, newSubject?: { name: string; color: string }): Promise<boolean> {
  parentsLock.unlock();
  return mediatorFor("kid").send(DecideJobCommand, { kidId, jobId, approve, newSubject });
}
