// IJobs.ts – Claude's work in the background: reading material, making exercises, checking a returned worksheet,
// drawing an avatar. A method returns once its job is written (an error the page shows); Claude works after.
// notify: the window loads again when the job is done.
import type { MaterialContext } from "../../../shared/contracts/inputs.ts";
import type { Job } from "../../domain/material/types.ts";
import type { AvatarAnswer } from "../../../shared/views/setup.ts";

export interface IJobs {
  readMaterial(kidId: string, files: string[], notify: () => void, context?: MaterialContext): Promise<Job>;
  addMaterialText(kidId: string, text: string, notify: () => void, context?: MaterialContext): Promise<Job>;
  makeExercises(kidId: string, subjectId: string, notify: () => void, topicId: string): Promise<Job>;
  retryJob(kidId: string, jobId: string, notify: () => void): Promise<void>;
  // Claude starts on a job that is on disk with status "running" (queued by a command). Returns at once.
  start(kidId: string, jobId: string, notify: () => void): void;
  drawAvatar(description: string, folder: string): Promise<AvatarAnswer>;
  // Jobs Claude works on right now: the data folder may not move meanwhile.
  busyJobs(): number;
  // Adults: material that waits is taken over now.
  approveWaiting(notify: () => void): Promise<number>;
  inbox(kidId: string): Promise<Job[]>;
}
