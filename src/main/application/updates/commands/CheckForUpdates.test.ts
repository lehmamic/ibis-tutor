import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { CheckForUpdatesCommand, CheckForUpdatesCommandHandler } from './CheckForUpdates.ts';

const view = (over: Partial<UpdateView> = {}) => ({ version: '1.0.0', available: false, ...over }) as UpdateView;

function setup(hasUpdater: boolean) {
  const actor = new FakeActor();
  const checks: number[] = [];
  const location = { missing: false, moving: false };
  const deps = {
    updates: {
      current: () =>
        hasUpdater
          ? {
              checkNow: async () => {
                checks.push(1);
                return view({ available: true });
              },
            }
          : null,
    },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(CheckForUpdatesCommand, new CheckForUpdatesCommandHandler(deps))],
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
  return { mediator, actor, checks };
}

test('the parents check for updates now and get the new view', async () => {
  const w = setup(true);
  await assert.rejects(w.mediator.send(CheckForUpdatesCommand, {}), { message: PARENTS_NEEDED });
  w.actor.parentsOpen = true;
  assert.equal((await w.mediator.send(CheckForUpdatesCommand, {})).available, true);
  assert.equal(w.checks.length, 1);
});

test('without an updater the check says that updates are not possible', async () => {
  const w = setup(false);
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(CheckForUpdatesCommand, {}), { message: 'Updates sind gerade nicht möglich.' });
});
