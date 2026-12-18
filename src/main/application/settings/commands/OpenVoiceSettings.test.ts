import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { IAppLifecycle } from '../../abstractions/IAppLifecycle.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { OpenVoiceSettingsCommand, OpenVoiceSettingsCommandHandler } from './OpenVoiceSettings.ts';

function world(opens: boolean) {
  const actor = new FakeActor();
  let calls = 0;
  const app = {
    openVoiceSettings: async () => {
      calls++;
      return opens;
    },
  } as unknown as IAppLifecycle;
  const mediator = createMediator(
    [register(OpenVoiceSettingsCommand, new OpenVoiceSettingsCommandHandler({ app }))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events: new RecordingEventLog(),
    }),
  );
  return { actor, mediator, calls: () => calls };
}

test('the answer says whether the system opened its voice settings', async () => {
  for (const opens of [true, false]) {
    const w = world(opens);
    w.actor.parentsOpen = true;
    assert.deepEqual(await w.mediator.send(OpenVoiceSettingsCommand, {}), { opened: opens });
  }
});

test('only the parents open them', async () => {
  const w = world(true);
  await assert.rejects(w.mediator.send(OpenVoiceSettingsCommand, {}), { message: PARENTS_NEEDED });
  assert.equal(w.calls(), 0);
});
