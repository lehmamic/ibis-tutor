import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { IsParentsOpenQuery, IsParentsOpenQueryHandler } from './IsParentsOpen.ts';

test('the answer follows the parents lock', async () => {
  const state = { open: false };
  const deps = { lock: { isOpen: () => state.open } } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(IsParentsOpenQuery, new IsParentsOpenQueryHandler(deps))],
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
  assert.equal(await mediator.send(IsParentsOpenQuery, {}), false);
  state.open = true;
  assert.equal(await mediator.send(IsParentsOpenQuery, {}), true);
});
