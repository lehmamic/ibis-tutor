import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loggingWorld } from '../../../../../test/fakes/logging.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { MAX_LOG_AREA, MAX_LOG_PAGE, MAX_LOG_SEARCH, ReadLogQuery } from './ReadLog.ts';

const T = '2026-12-10T10:00:00.000Z';

function world() {
  const w = loggingWorld();
  w.records.push(
    { key: `${T}#0`, t: T, level: 'info', area: 'claude', event: 'call.start', fields: { correlationId: 'c1' } },
    { key: `${T}#1`, t: T, level: 'error', area: 'jobs', event: 'job.failed', fields: { durationMs: 12 } },
  );
  return w;
}

test('only the parents read the log', async () => {
  const w = world();
  await assert.rejects(w.mediator.send(ReadLogQuery, {}), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  const page = await w.mediator.send(ReadLogQuery, {});
  assert.deepEqual(
    page.entries.map((e) => [e.key, e.event, e.durationMs, e.group]),
    [
      [`${T}#1`, 'job.failed', 12, undefined],
      [`${T}#0`, 'call.start', undefined, 'c1'],
    ],
  );
  assert.deepEqual(page.areas, ['claude', 'jobs']);
});

test('a live read needs the open lock but does not keep it open', async () => {
  const w = world();
  await assert.rejects(w.mediator.send(ReadLogQuery, { live: true }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  await w.mediator.send(ReadLogQuery, { live: true });
  assert.equal(w.actor.touched, 0);
  await w.mediator.send(ReadLogQuery, {});
  assert.equal(w.actor.touched, 1);
});

test('an area from the file is a valid filter', async () => {
  const w = world();
  w.actor.parentsOpen = true;
  w.records.push({ key: `${T}#2`, t: T, level: 'warn', area: 'odd.area_2', event: 'x', fields: {} });
  const page = await w.mediator.send(ReadLogQuery, { areas: ['odd.area_2'] });
  assert.deepEqual(
    page.entries.map((e) => e.event),
    ['x'],
  );
});

test('the filters reach the page', async () => {
  const w = world();
  w.actor.parentsOpen = true;
  const page = await w.mediator.send(ReadLogQuery, { levels: ['error'], text: 'FAILED', areas: ['jobs'] });
  assert.deepEqual(
    page.entries.map((e) => e.event),
    ['job.failed'],
  );
  const group = await w.mediator.send(ReadLogQuery, { group: 'c1' });
  assert.equal(group.group?.count, 1);
});

test('bad input is refused', async () => {
  const w = world();
  w.actor.parentsOpen = true;
  const refuse = (input: Record<string, unknown>) => assert.rejects(w.mediator.send(ReadLogQuery, input as never));
  await refuse({ text: 'x'.repeat(MAX_LOG_SEARCH + 1) });
  await refuse({ limit: MAX_LOG_PAGE + 1 });
  await refuse({ limit: 0 });
  await refuse({ before: '../main.log' });
  await refuse({ after: 'yesterday#1' });
  await refuse({ levels: ['loud'] });
  await refuse({ areas: [' '] });
  await refuse({ areas: ['x'.repeat(MAX_LOG_AREA + 1)] });
  await refuse({ since: 'last week' });
});
