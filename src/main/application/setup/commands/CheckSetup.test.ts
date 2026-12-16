import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { CheckSetupCommand, CheckSetupCommandHandler } from './CheckSetup.ts';

test('the check is open to everyone and returns the fresh tools view', async () => {
  const view = { checked: true };
  const deps = { setup: { check: async () => view } } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(CheckSetupCommand, new CheckSetupCommandHandler(deps))],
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
  assert.equal(await mediator.send(CheckSetupCommand, {}), view);
});
