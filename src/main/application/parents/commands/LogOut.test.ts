import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { LogOutCommand, LogOutCommandHandler } from './LogOut.ts';

test('logging out closes the parents area', async () => {
  const state = { open: true };
  const deps = { lock: { lock: () => (state.open = false) } } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(LogOutCommand, new LogOutCommandHandler(deps))],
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
  assert.equal(await mediator.send(LogOutCommand, {}), true);
  assert.equal(state.open, false);
});
