import type { JobKind } from '../../domain/material/types.ts';

export type JobEnd = { kind: JobKind; outcome: 'done' | 'failed' };

export type JobNotify = (end?: JobEnd) => void;

export interface IJobs {
  start(kidId: string, jobId: string, notify: JobNotify): void;
  cancel(kidId: string, jobId: string): void;
  busyJobs(): number;
  approveWaiting(notify: () => void): Promise<number>;
}
