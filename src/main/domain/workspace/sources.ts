import { isHomework } from '../material/homework.ts';
import type { Job, MaterialFile, WebFind } from '../material/types.ts';
import { canonical } from '../topics/Topic.ts';
import type { TopicProps } from '../topics/types.ts';
import type { ReportedGap } from './types.ts';

export type Source = { materialId: string; subject: string; topicId?: string; title: string; find?: WebFind };

export type PendingFind = { subject: string; topicId?: string; title: string; status: 'searching' | 'waiting' };

type SourceJob = Pick<Job, 'id' | 'kind' | 'status' | 'subjectId' | 'topicId' | 'title' | 'find'>;

export type ComputedGap = { subject: string; topicId: string; topic: string };

// Why no homework: lessons, sheets and scopes are built from sources, and homework must not be explained away there.
export function approvedSources(
  files: readonly MaterialFile[],
  jobs: readonly SourceJob[],
  topics: readonly TopicProps[],
): Source[] {
  return files.flatMap((file) => {
    const job = jobs.find((j) => j.id === file.jobId);
    if (job?.status !== 'approved' || !job.subjectId || isHomework(job)) return [];
    const topicId = canonical(topics, job.topicId)?.id;
    return [
      {
        materialId: file.id,
        subject: job.subjectId,
        ...(topicId ? { topicId } : {}),
        title: job.find?.title ?? job.title,
        ...(job.find ? { find: job.find } : {}),
      },
    ];
  });
}

// Why no address and no content: a find that waits for the parents is not a source yet.
export function pendingFinds(jobs: readonly SourceJob[], topics: readonly TopicProps[]): PendingFind[] {
  return jobs.flatMap((job) => {
    const searching = job.kind === 'source-search' && job.status === 'running';
    const waiting = job.kind === 'source' && job.status === 'waiting';
    if (!searching && !waiting) return [];
    const topicId = canonical(topics, job.topicId)?.id;
    const status = searching ? 'searching' : 'waiting';
    return [{ subject: job.subjectId, ...(topicId ? { topicId } : {}), title: job.title, status }];
  });
}

export function computedGaps(topics: readonly TopicProps[], sources: readonly Source[]): ComputedGap[] {
  const covered = new Set(sources.map((s) => s.topicId).filter(Boolean));
  return topics
    .filter((t) => !t.mergedInto && t.status === 'active' && !covered.has(t.id))
    .map((t) => ({ subject: t.subject, topicId: t.id, topic: t.name }));
}

export type OpenGaps = { computed: ComputedGap[]; reported: ReportedGap[] };

export function openGaps(
  subject: string,
  topics: readonly TopicProps[],
  sources: readonly Source[],
  reported: readonly ReportedGap[],
): OpenGaps {
  const ofSubject = topics.filter((t) => t.subject === subject);
  return { computed: computedGaps(ofSubject, sources), reported: reported.filter((g) => !g.closed) };
}

export const openGapCount = (gaps: OpenGaps): number => gaps.computed.length + gaps.reported.length;
