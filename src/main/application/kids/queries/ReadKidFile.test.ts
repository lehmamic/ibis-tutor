import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { KidDeps } from '../KidDeps.ts';
import { ReadKidFileQuery, ReadKidFileQueryHandler } from './ReadKidFile.ts';

function reading() {
  const asked: unknown[][] = [];
  const deps = {
    kids: {
      read: async (...args: unknown[]) => {
        asked.push(args);
        return { read: true };
      },
    },
  } as unknown as KidDeps;
  const mediator = createMediator(
    [register(ReadKidFileQuery, new ReadKidFileQueryHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: new FakeActor(),
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, asked };
}

test('a known kid file is read with its fallback', async () => {
  const w = reading();
  assert.deepEqual(await w.mediator.send(ReadKidFileQuery, { kidId: 'kim', name: 'plan.json', fallback: [] }), {
    read: true,
  });
  assert.deepEqual(w.asked, [['kim', 'plan.json', []]]);
});

test('a file name outside the list is refused', async () => {
  const w = reading();
  await assert.rejects(
    w.mediator.send(ReadKidFileQuery, {
      kidId: 'kim',
      name: 'secret.json' as 'plan.json' as 'plan.json',
      fallback: null,
    }),
  );
  assert.deepEqual(w.asked, []);
});

test('the window reads the own pictures of a kid', async () => {
  const w = reading();
  await w.mediator.send(ReadKidFileQuery, { kidId: 'kim', name: 'avatars.json', fallback: [] });
  assert.deepEqual(w.asked, [['kim', 'avatars.json', []]]);
});
