import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { topicDeps } from '../../../../../test/fakes/topics.ts';
import type { TopicMerged } from '../../../domain/topics/events.ts';
import { GoalsFollowTopicMerge } from './GoalsFollowTopicMerge.ts';

const KID = 'kim';

const merged: TopicMerged = {
  type: 'TopicMerged',
  fromId: 'tp-a',
  fromName: 'A',
  intoId: 'tp-b',
  intoName: 'B',
  reason: 'kid',
};

test('goals and plan steps of the merged topic point to the topic it was merged into', async () => {
  const w = topicDeps();
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'G',
        subject: 'fr',
        kind: 'topic',
        topics: [],
        topicIds: ['tp-a', 'tp-b'],
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-1',
        goalId: 'g-1',
        subject: 'fr',
        date: TODAY,
        minutes: 15,
        kind: 'practice',
        title: 'S',
        focus: [],
        topicId: 'tp-a',
        status: 'open',
      },
      {
        id: 's-2',
        goalId: 'g-1',
        subject: 'fr',
        date: TODAY,
        minutes: 15,
        kind: 'practice',
        title: 'T',
        focus: [],
        topicId: 'tp-c',
        status: 'open',
      },
    ],
  });
  w.goals.begin(KID);
  await new GoalsFollowTopicMerge(w.goals).handle(KID, merged);
  await w.goals.commit(KID);
  w.goals.end(KID);
  assert.deepEqual(w.goals.of(KID).goals[0].topicIds, ['tp-b']);
  assert.deepEqual(
    w.goals.of(KID).plan.map((s) => s.topicId),
    ['tp-b', 'tp-c'],
  );
});

test('a kid without goals stays without goals', async () => {
  const w = topicDeps();
  w.goals.begin(KID);
  await new GoalsFollowTopicMerge(w.goals).handle(KID, merged);
  await w.goals.commit(KID);
  w.goals.end(KID);
  assert.deepEqual(w.goals.of(KID).goals, []);
});
