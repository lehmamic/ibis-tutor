import type { Job } from '../material/types.ts';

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
): Set<string> =>
  new Set(
    jobs
      .filter((j) => j.id !== exceptJob && j.status === 'approved' && j.subjectId === subjectId)
      .flatMap((j) => j.result?.stumblingBlocks ?? []),
  );
