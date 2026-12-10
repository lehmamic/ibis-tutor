import type { AvatarAnswer } from '../../../shared/views/setup.ts';
import type { Job } from '../../domain/material/types.ts';

export interface IJobs {
  start(kidId: string, jobId: string, notify: () => void): void;
  drawAvatar(description: string, folder: string): Promise<AvatarAnswer>;
  cancelAvatar(): void;
  busyJobs(): number;
  approveWaiting(notify: () => void): Promise<number>;
  inbox(kidId: string): Promise<Job[]>;
}
