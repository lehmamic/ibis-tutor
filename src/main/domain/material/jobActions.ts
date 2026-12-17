import type { Job } from './types.ts';

export type JobActions = {
  correct: boolean;
  cancel: boolean;
  fixFiles: boolean;
  decide: 'approve' | 'retry' | null;
  retry: boolean;
  withdrawFailed: boolean;
  waitsForParents: boolean;
  openForParents: boolean;
  attention: boolean;
  notice: boolean;
  withdraw: boolean;
};

type JobState = Pick<Job, 'kind' | 'status' | 'materialId' | 'lesson' | 'reference'>;

// Why adults differ: they approve nothing by hand; what Claude makes is taken over, so they only see what failed.
export function jobActions(job: JobState, adults: boolean): JobActions {
  const ownSheet = job.kind === 'worksheet-check';
  const waiting = job.status === 'waiting';
  // Why: a lesson or sheet the app showed directly stays in the parents' inbox until they saw or withdrew it.
  const shown = job.kind === 'lesson' ? job.lesson : job.kind === 'reference' ? job.reference : undefined;
  const unseen = job.status === 'approved' && shown?.noticed === false;
  return {
    correct: !!job.materialId && (adults ? job.status === 'approved' : waiting),
    // Why not a sheet check: the returned sheet waits for the check and has no way back from a cancelled one.
    cancel: !ownSheet && job.status === 'running',
    fixFiles: !!job.materialId && job.kind !== 'source' && (waiting || job.status === 'failed'),
    decide: waiting ? (adults ? 'retry' : 'approve') : null,
    retry: job.status === 'failed',
    withdrawFailed: adults && job.status === 'failed' && !!job.materialId,
    waitsForParents: !ownSheet && (waiting || (adults && job.status === 'failed')),
    openForParents: !ownSheet && (waiting || job.status === 'running' || job.status === 'failed' || unseen),
    attention: waiting || job.status === 'running' || job.status === 'failed' || unseen,
    notice: unseen,
    withdraw: unseen,
  };
}
