import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks, goalDeps, LIVE_CONVERSATIONS, RecordingEventLog, TODAY } from '../../../../../test/fakes/goals.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { SetTopicLevelsCommand, SetTopicLevelsCommandHandler } from './SetTopicLevels.ts';

const KID = 'kim';

function world() {
  const w = goalDeps();
  for (const id of ['tp-fam', 'tp-zahl'])
    w.topics.topics.push({ id, subject: 'fr', name: id, status: 'active', created: TODAY });
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'Unité 2',
        subject: 'fr',
        kind: 'topic',
        scope: { topicIds: ['tp-fam', 'tp-zahl'] },
        status: 'active',
        created: TODAY,
      },
      {
        id: 'g-2',
        title: 'Alt',
        subject: 'fr',
        kind: 'topic',
        scope: { topicIds: [] },
        status: 'dropped',
        created: TODAY,
      },
    ],
  });
  const mediator = createMediator(
    [register(SetTopicLevelsCommand, new SetTopicLevelsCommandHandler(w.deps))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [w.topics, w.goals],
      events: new RecordingEventLog(),
    }),
  );
  return { ...w, mediator };
}

test('levels are saved for the goal topics; unknown topics and unknown levels are ignored', async () => {
  const w = world();
  const levels = await w.mediator.send(SetTopicLevelsCommand, {
    kidId: KID,
    goalId: 'g-1',
    levels: { 'tp-fam': 'known', 'tp-zahl': 'expert', Fremd: 'new' },
  });
  assert.equal(levels['tp-fam'], 'known');
  assert.notEqual(levels['tp-zahl'] as string, 'expert');
  assert.equal('Fremd' in levels, false);
  assert.equal(w.goals.of(KID).goals[0].topicLevels?.['tp-fam'], 'known');
});

test('a goal that is gone or not active cannot be rated', async () => {
  const w = world();
  await assert.rejects(w.mediator.send(SetTopicLevelsCommand, { kidId: KID, goalId: 'g-x', levels: {} }));
  await assert.rejects(w.mediator.send(SetTopicLevelsCommand, { kidId: KID, goalId: 'g-2', levels: { Tiere: 'new' } }));
});
