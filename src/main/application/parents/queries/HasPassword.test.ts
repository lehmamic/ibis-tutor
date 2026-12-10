import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { HasPasswordQuery, HasPasswordQueryHandler } from './HasPassword.ts';

function asking(has: boolean) {
  const deps = { password: { hasPassword: async () => has } } as unknown as SettingsDeps;
  return createMediator(
    [register(HasPasswordQuery, new HasPasswordQueryHandler(deps))],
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
}

test('the answer follows whether a password is set', async () => {
  assert.equal(await asking(true).send(HasPasswordQuery, {}), true);
  assert.equal(await asking(false).send(HasPasswordQuery, {}), false);
});
