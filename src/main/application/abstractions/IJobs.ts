// IJobs.ts – Claude's work in the background: reading material, making exercises, checking a returned worksheet,
// drawing an avatar. Commands queue a job (MaterialJob.queue); Claude starts on it after the save (start).
// notify: the window loads again when the job is done.
import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { Job } from '../../domain/material/types.ts';

export interface IJobs {
  // Claude starts on a job that is on disk with status "running" (queued by a command). Returns at once.
  start(kidId: string, jobId: string, notify: () => void): void;
  drawAvatar(description: string, folder: string): Promise<AvatarAnswer>;
  // Jobs Claude works on right now: the data folder may not move meanwhile.
  busyJobs(): number;
  // Adults: material that waits is taken over now.
  approveWaiting(notify: () => void): Promise<number>;
  inbox(kidId: string): Promise<Job[]>;
}
