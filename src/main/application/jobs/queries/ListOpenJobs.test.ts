import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import { ListOpenJobsQuery } from './ListOpenJobs.ts';

const KID = 'kim';

function world() {
  const w = jobMediator({ status: 'running', result: undefined });
  w.jobs.files.set('job-2', waitingJob('job-2'));
  w.jobs.files.set('job-3', waitingJob('job-3', { kind: 'worksheet-check' }));
  w.jobs.files.set('job-4', waitingJob('job-4', { status: 'approved' }));
  w.actor.actor = 'app';
  return { ...w, ask: () => w.mediator.send(ListOpenJobsQuery, {}) };
}

test('a running job is resumed; in the mode for children no job is approved on its own', async () => {
  assert.deepEqual(await world().ask(), [{ kidId: KID, resume: ['job-1'], approve: [] }]);
});

test("the adults' own waiting material is approved on its own, a worksheet check never", async () => {
  const w = world();
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  assert.deepEqual(await w.ask(), [{ kidId: KID, resume: ['job-1'], approve: ['job-2'] }]);
  w.mode.adultProfile = 'someone-else';
  assert.deepEqual(await w.ask(), [{ kidId: KID, resume: ['job-1'], approve: [] }]);
});

test('a kid without open jobs is left out', async () => {
  const w = world();
  w.jobs.files.clear();
  assert.deepEqual(await w.ask(), []);
});
