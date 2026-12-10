import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { SetAutoUpdatesCommand, SetAutoUpdatesCommandHandler } from './SetAutoUpdates.ts';

function setup() {
  const actor = new FakeActor();
  const calls: boolean[] = [];
  const location = { missing: false, moving: false };
  const deps = {
    updates: {
      current: () => ({
        setAuto: async (on: boolean) => {
          calls.push(on);
          return { auto: on } as UpdateView;
        },
      }),
    },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(SetAutoUpdatesCommand, new SetAutoUpdatesCommandHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: location,
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { mediator, actor, calls };
}

test('the parents switch automatic updates on and off', async () => {
  const w = setup();
  await assert.rejects(w.mediator.send(SetAutoUpdatesCommand, { on: true }), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  assert.equal((await w.mediator.send(SetAutoUpdatesCommand, { on: true })).auto, true);
  assert.equal((await w.mediator.send(SetAutoUpdatesCommand, { on: false })).auto, false);
  assert.deepEqual(w.calls, [true, false]);
});

test('only the value true switches it on', async () => {
  const w = setup();
  w.actor.parentsOpen = true;
  await w.mediator.send(SetAutoUpdatesCommand, { on: 'true' });
  await w.mediator.send(SetAutoUpdatesCommand, { on: 1 });
  assert.deepEqual(w.calls, [false, false]);
});
