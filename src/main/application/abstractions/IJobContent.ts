import type { Job } from '../../domain/material/types.ts';

export interface IJobContent {
  kidExists(kidId: string): Promise<boolean>;
  // Why only what is missing: a half saved approval must add the rest, and a second one nothing.
  addToPractice(kidId: string, job: Readonly<Job>): Promise<void>;
  // Why: after a half saved approval the subject must not count the material again.
  inPractice(kidId: string, job: Readonly<Job>): Promise<boolean>;
}
