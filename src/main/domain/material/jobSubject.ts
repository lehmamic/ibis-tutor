import type { Job } from './types.ts';

// Why approved, rejected and checks keep it: their subject is history; an open job must not file into a subject
// that is gone, so it asks for one again with the old name as a suggestion.
export function withKnownSubject(job: Job, isSubject: (subjectId: string) => boolean): Job {
  const keeps = job.status === 'approved' || job.status === 'rejected' || job.kind === 'worksheet-check';
  if (!job.subjectId || keeps || isSubject(job.subjectId)) return job;
  const open: Job = { ...job, subjectId: '', subject: '' };
  if (job.subject) open.suggestedSubject = job.subject;
  delete open.topicId;
  return open;
}
