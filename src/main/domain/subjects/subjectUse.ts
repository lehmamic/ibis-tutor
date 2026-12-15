import type { Job } from '../material/types.ts';

type OtherJobs = Pick<Job, 'id' | 'subjectId'>[];

export const subjectStillUsed = (
  subjectsWithSessions: ReadonlySet<string>,
  jobs: OtherJobs,
  subjectId: string,
  exceptJob: string,
): boolean => subjectsWithSessions.has(subjectId) || jobs.some((j) => j.id !== exceptJob && j.subjectId === subjectId);
