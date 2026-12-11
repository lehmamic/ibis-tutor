import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import type { JobTiming } from '../../../domain/material/types.ts';
import { GetJobTimingsQuery, GetJobTimingsQueryHandler } from './GetJobTimings.ts';

const timing: JobTiming = {
  kind: 'material',
  pages: 2,
  files: 2,
  totalMs: 120_000,
  steps: [{ step: 'reading', ms: 120_000 }],
  outcome: 'read',
  attempts: 1,
  finishedAt: '2026-12-11T10:00:00.000Z',
};

test('the parents see the timings of all finished jobs, and older jobs without a timing are counted as no data', async () => {
  const w = jobMediator({ timing });
  w.jobs.files.set('job-2', waitingJob('job-2'));
  w.jobs.files.set('job-3', waitingJob('job-3', { status: 'running', timing: undefined }));
  const report = await new GetJobTimingsQueryHandler(w.jobDeps).handle({});
  assert.deepEqual([report.count, report.noData], [1, 1]);
  assert.deepEqual(report.perKind, [{ kind: 'material', count: 1, medianMs: 120_000, medianPerPageMs: 60_000 }]);
  assert.equal(GetJobTimingsQuery.access, 'parents');
});
