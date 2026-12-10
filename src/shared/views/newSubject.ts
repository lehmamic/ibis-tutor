import type { Job } from './material.ts';

export const newSubjectName = (job: Pick<Job, 'suggestedSubject' | 'topics'>): string =>
  job.suggestedSubject?.trim() || job.topics?.[0]?.trim() || 'Allgemein';
