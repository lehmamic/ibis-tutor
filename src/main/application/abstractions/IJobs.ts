import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { JobKind } from '../../domain/material/types.ts';

export type JobEnd = { kind: JobKind; outcome: 'done' | 'failed'; title: string };

export type JobNotify = (end?: JobEnd) => void;

export interface IJobs {
  start(kidId: string, jobId: string, notify: JobNotify): void;
  cancel(kidId: string, jobId: string): void;
  drawAvatar(description: string, folder: string): Promise<AvatarAnswer>;
  cancelAvatar(): void;
  busyJobs(): number;
  approveWaiting(notify: () => void): Promise<number>;
}
