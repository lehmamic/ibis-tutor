import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { GetUpdatesQuery, GetUpdatesQueryHandler } from './GetUpdates.ts';

function setup(hasUpdater: boolean, folderMissing = false) {
  const location = { missing: folderMissing, moving: false };
  const deps = {
    updates: { current: () => (hasUpdater ? { view: () => ({ version: '1.0.0' }) as UpdateView } : null) },
  } as unknown as SettingsDeps;
  return createMediator(
    [register(GetUpdatesQuery, new GetUpdatesQueryHandler(deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: new FakeActor(),
      folder: location,
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
}

test('the update view is returned for everyone', async () => {
  assert.equal((await setup(true).send(GetUpdatesQuery, {}))?.version, '1.0.0');
});

test('there is no view while the updater is not there, even when the data folder is missing', async () => {
  assert.equal(await setup(false, true).send(GetUpdatesQuery, {}), null);
});
