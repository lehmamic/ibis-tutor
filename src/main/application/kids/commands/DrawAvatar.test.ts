import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import type { AvatarOrder } from '../../abstractions/IClaudeWork.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { KidDeps } from '../KidDeps.ts';
import {
  AVATAR_DESCRIPTION_CHARS,
  AVATAR_INSTRUCTIONS,
  DrawAvatarCommand,
  DrawAvatarCommandHandler,
} from './DrawAvatar.ts';

function drawing() {
  const asked: { prompt: string; instructions: string; folder: string }[] = [];
  const deps = {
    location: { home: '/data' },
    claude: {
      drawAvatar: async (order: AvatarOrder, folder: string) => {
        asked.push({ ...order, folder });
        return { ok: true as const, avatar: 'data:image/svg+xml,x' };
      },
    },
  } as unknown as KidDeps;
  const mediator = createMediator(
    [register(DrawAvatarCommand, new DrawAvatarCommandHandler(deps))],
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
  return { mediator, asked };
}

test('the avatar is drawn in the data folder from the trimmed description', async () => {
  const w = drawing();
  const answer = await w.mediator.send(DrawAvatarCommand, { description: '  a blue owl  ' });
  assert.deepEqual(w.asked, [
    { instructions: AVATAR_INSTRUCTIONS, prompt: 'Beschreibung: a blue owl', folder: '/data' },
  ]);
  assert.equal((answer as { ok: boolean }).ok, true);
});

test('a very long description is clipped to 300 characters', async () => {
  const w = drawing();
  await w.mediator.send(DrawAvatarCommand, { description: 'x'.repeat(500) });
  assert.equal(w.asked[0].prompt, 'Beschreibung: ' + 'x'.repeat(AVATAR_DESCRIPTION_CHARS));
});
