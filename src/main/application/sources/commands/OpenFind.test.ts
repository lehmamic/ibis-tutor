import assert from 'node:assert/strict';
import { test } from 'node:test';

import { find, KID, sourceJob, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { ONLY_PARENTS_OPEN, OpenFindCommand } from './OpenFind.ts';

test('the parents open a waiting find; the kid opens only an approved find the parents allowed', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-1'));
  s.put(sourceJob('job-2', { status: 'approved' }));
  s.put(sourceJob('job-3', { status: 'approved', find: find('https://example.ch/open', { kidMayOpen: true }) }));
  for (const jobId of ['job-1', 'job-2'])
    await assert.rejects(s.mediator.send(OpenFindCommand, { kidId: KID, jobId }), { message: ONLY_PARENTS_OPEN });
  await s.mediator.send(OpenFindCommand, { kidId: KID, jobId: 'job-3' });
  s.w.actor.parentsOpen = true;
  await s.mediator.send(OpenFindCommand, { kidId: KID, jobId: 'job-1' });
  assert.deepEqual(s.opened, ['https://example.ch/open', 'https://example.ch/job-1']);
});
