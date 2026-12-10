import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-event-log-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const { takeEvents } = await import('../../../../test/helpers/events.ts');
const { JsonlEventLog } = await import('./JsonlEventLog.ts');
const KID = 'kim-events';

test('telling an event never throws, also when it cannot be saved', async () => {
  const errors: unknown[] = [];
  const log = new JsonlEventLog({
    debug: () => {},
    error: (...args: unknown[]) => {
      errors.push(args);
    },
  });
  await log.tell('../not-a-kid', { type: 'ProfileChanged', nickname: 'Kim' });
  await log.tell('kim', { type: 'NoSuchEvent' } as never);
  assert.equal(errors.length, 1, 'an event without a text is logged');
});

test('an event the app raises for itself (JobQueued) never reaches Ibis and is no error', async () => {
  const errors: string[] = [];
  const log = new JsonlEventLog({
    debug: () => {},
    error: (m: string) => {
      errors.push(m);
    },
  });
  await takeEvents(KID);
  await log.write(KID, [
    { type: 'JobQueued', jobId: 'job-1', news: 'inbox' } as never,
    { type: 'SubjectAdded', subjectId: 'ma', name: 'Mathe' } as never,
  ]);
  const taken = await takeEvents(KID);
  assert.equal(taken.length, 1);
  assert.doesNotMatch(taken[0].text, /job-1/);
  assert.deepEqual(errors, []);
});
