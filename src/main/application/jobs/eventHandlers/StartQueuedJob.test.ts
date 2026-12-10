import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { JobQueued } from '../../../domain/material/events.ts';
import { StartQueuedJob } from './StartQueuedJob.ts';

const queued: JobQueued = { type: 'JobQueued', jobId: 'job-1', news: 'plan' };

function world() {
  const started: { kidId: string; jobId: string; notify: () => void }[] = [];
  const news: string[] = [];
  const handler = new StartQueuedJob(
    { start: (kidId, jobId, notify) => started.push({ kidId, jobId, notify }) },
    { news: (n) => news.push(n) },
  );
  return { handler, started, news };
}

test('a queued job is started for its kid and the window hears the news', async () => {
  const w = world();
  await w.handler.handle('kim', queued);
  assert.deepEqual(
    w.started.map((s) => [s.kidId, s.jobId]),
    [['kim', 'job-1']],
  );
  assert.deepEqual(w.news, ['plan']);
});

test('the job tells the window again when it asks to notify, and the handler runs after the commit', async () => {
  const w = world();
  await w.handler.handle('kim', queued);
  w.started[0].notify();
  assert.deepEqual(w.news, ['plan', 'plan']);
  assert.equal(w.handler.afterCommit, true);
});
