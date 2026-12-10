import type { Job } from '../material/types.ts';
import { sheetBlocks } from '../progress/stumblingBlocks.ts';

type OtherJobs = Pick<Job, 'id' | 'subjectId'>[];

export const subjectStillUsed = (
  subjectsWithSessions: ReadonlySet<string>,
  jobs: OtherJobs,
  subjectId: string,
  exceptJob: string,
): boolean => subjectsWithSessions.has(subjectId) || jobs.some((j) => j.id !== exceptJob && j.subjectId === subjectId);

export const stumblingBlocksGiven = (
  jobs: Pick<Job, 'id' | 'subjectId' | 'status' | 'result'>[],
  subjectId: string,
  exceptJob: string,
): Set<string> => new Set(sheetBlocks(jobs, { fits: (j) => j.id !== exceptJob && j.subjectId === subjectId }));
