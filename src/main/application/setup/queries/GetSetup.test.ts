import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { GetSetupQuery, GetSetupQueryHandler } from './GetSetup.ts';

test('the setup view is the current one without a new check', async () => {
  const view = { current: true };
  const calls: string[] = [];
  const deps = {
    setup: {
      view: () => view,
      check: async () => calls.push('check'),
    },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(GetSetupQuery, new GetSetupQueryHandler(deps))],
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
  assert.equal(await mediator.send(GetSetupQuery, {}), view);
  assert.deepEqual(calls, []);
});
