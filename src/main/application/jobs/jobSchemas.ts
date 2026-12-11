import { z } from 'zod';

export const JOB_ID = z.string().regex(/^job-\d+$/, 'a job id looks like job-<number>');
