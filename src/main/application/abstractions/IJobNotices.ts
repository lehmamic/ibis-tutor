import type { JobEnd } from './IJobs.ts';

export type JobNotice = { title: string; body: string };

export type JobEndNote = JobEnd & { kidId: string; jobId: string };

export interface IJobNotices {
  jobEnded(note: JobEndNote, notice: JobNotice): void;
}
