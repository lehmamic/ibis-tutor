import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { UpdateChannel } from '../../../../shared/contracts/settings.ts';
import type { UpdateView } from '../../../../shared/views/settings.ts';
import { KidError } from '../../../domain/KidError.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { SettingsDeps } from '../../settings/SettingsDeps.ts';
import { SetUpdateChannelCommand, SetUpdateChannelCommandHandler } from './SetUpdateChannel.ts';

function setup(hasUpdater = true) {
  const actor = new FakeActor();
  const calls: UpdateChannel[] = [];
  const location = { missing: false, moving: false };
  const deps = {
    updates: {
      current: () =>
        hasUpdater
          ? {
              setChannel: async (channel: UpdateChannel) => {
                calls.push(channel);
                return { channel } as UpdateView;
              },
            }
          : null,
    },
  } as unknown as SettingsDeps;
  const mediator = createMediator(
    [register(SetUpdateChannelCommand, new SetUpdateChannelCommandHandler(deps))],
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

test('the parents choose the update channel', async () => {
  const w = setup();
  await assert.rejects(w.mediator.send(SetUpdateChannelCommand, { channel: 'prerelease' }), {
    message: PARENTS_NEEDED,
  });
  w.actor.parentsOpen = true;
  const view = await w.mediator.send(SetUpdateChannelCommand, { channel: 'prerelease' });
  assert.equal(view.channel, 'prerelease');
  assert.deepEqual(w.calls, ['prerelease']);
});

test('an unknown channel is refused for the parents before the updater is asked', async () => {
  const w = setup();
  w.actor.parentsOpen = true;
  await assert.rejects(
    w.mediator.send(SetUpdateChannelCommand, { channel: 'beta' }),
    (e) => e instanceof KidError && e.message === 'Unbekannter Kanal.',
  );
  assert.deepEqual(w.calls, []);
});

test('without an updater the channel cannot be set', async () => {
  const w = setup(false);
  w.actor.parentsOpen = true;
  await assert.rejects(w.mediator.send(SetUpdateChannelCommand, { channel: 'stable' }), {
    message: 'Updates sind gerade nicht möglich.',
  });
});
