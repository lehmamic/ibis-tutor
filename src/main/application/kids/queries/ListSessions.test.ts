import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import type { KidDeps } from '../KidDeps.ts';
import { ListSessionsQuery, ListSessionsQueryHandler } from './ListSessions.ts';

function sessions() {
  const asked: string[] = [];
  const deps = {
    sessions: {
      recent: async (id: string, count: number) => {
        asked.push(`${id}:${count}`);
        return [{ id: 's1' }];
      },
    },
  } as unknown as KidDeps;
  const mediator = createMediator(
    [register(ListSessionsQuery, new ListSessionsQueryHandler(deps))],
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

test('the recent sessions of the kid come back', async () => {
  const w = sessions();
  assert.deepEqual(await w.mediator.send(ListSessionsQuery, { kidId: 'kim' }), [{ id: 's1' }]);
  assert.deepEqual(w.asked, ['kim:30']);
});

test('a broken kid id is refused before the store is asked', async () => {
  const w = sessions();
  await assert.rejects(w.mediator.send(ListSessionsQuery, { kidId: '../x' }));
  assert.deepEqual(w.asked, []);
});
