import type { JobEnd } from './IJobs.ts';

export type JobEndNote = JobEnd & { kidId: string; jobId: string };

export interface IJobNotices {
  jobEnded(note: JobEndNote): void;
}
