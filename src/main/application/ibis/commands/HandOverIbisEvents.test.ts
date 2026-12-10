import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { HandOverIbisEventsCommand } from './HandOverIbisEvents.ts';

const KID = 'kim';
const event = (text: string) => ({ at: '2026-12-07T09:00:00.000Z', text });

test('handing over removes exactly the events the talk got and keeps the ones added since', async () => {
  const w = ibisWorld();
  w.ibisEvents.push(event('shown'), event('new'));
  await w.as('app').send(HandOverIbisEventsCommand, { kidId: KID, events: [event('shown')] });
  assert.deepEqual(w.ibisEvents, [event('new')]);
  await w.as('app').send(HandOverIbisEventsCommand, { kidId: KID, events: [event('shown')] });
  assert.deepEqual(w.ibisEvents, [event('new')]);
});
