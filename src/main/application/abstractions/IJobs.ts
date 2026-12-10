import type { AvatarAnswer } from '../../../shared/views/setup.ts';

export interface IJobs {
  start(kidId: string, jobId: string, notify: () => void): void;
  drawAvatar(description: string, folder: string): Promise<AvatarAnswer>;
  cancelAvatar(): void;
  busyJobs(): number;
  approveWaiting(notify: () => void): Promise<number>;
}
