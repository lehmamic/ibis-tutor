import type { Job, MaterialFile } from '../material/types.ts';
import { canonical } from '../topics/Topic.ts';
import type { TopicProps } from '../topics/types.ts';

export type Source = { materialId: string; subject: string; topicId?: string; title: string };

export type ComputedGap = { subject: string; topicId: string; topic: string };

export function approvedSources(
  files: readonly MaterialFile[],
  jobs: readonly Pick<Job, 'id' | 'status' | 'subjectId' | 'topicId' | 'title'>[],
  topics: readonly TopicProps[],
): Source[] {
  return files.flatMap((file) => {
    const job = jobs.find((j) => j.id === file.jobId);
    if (job?.status !== 'approved' || !job.subjectId) return [];
    const topicId = canonical(topics, job.topicId)?.id;
    return [{ materialId: file.id, subject: job.subjectId, ...(topicId ? { topicId } : {}), title: job.title }];
  });
}

export function computedGaps(topics: readonly TopicProps[], sources: readonly Source[]): ComputedGap[] {
  const covered = new Set(sources.map((s) => s.topicId).filter(Boolean));
  return topics
    .filter((t) => !t.mergedInto && t.status === 'active' && !covered.has(t.id))
    .map((t) => ({ subject: t.subject, topicId: t.id, topic: t.name }));
}
