// GetPracticeScope.test.ts – What a step, a goal or a topic practises, through the mediator.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { GetPracticeScopeQuery } from './GetPracticeScope.ts';

const KID = 'kim';

test("GetPracticeScope: a step's topic, else its goal's topics; one topic; English errors for Ibis", async () => {
  const w = topicMediator();
  w.topics.topics.push(
    topic('tp-z', 'ma'),
    topic('tp-y', 'ma'),
    topic('tp-old', 'ma', { mergedInto: 'tp-z' }),
    topic('tp-f'),
  );
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-z',
        title: 'Z',
        subject: 'ma',
        kind: 'topic',
        topics: [],
        topicIds: ['tp-old', 'tp-y'],
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [
      {
        id: 's-one',
        goalId: 'g-z',
        subject: 'ma',
        date: TODAY,
        minutes: 15,
        kind: 'practice',
        title: 'S',
        focus: [],
        topicId: 'tp-y',
        status: 'open',
      },
      {
        id: 's-mixed',
        goalId: 'g-z',
        subject: 'ma',
        date: TODAY,
        minutes: 15,
        kind: 'practice',
        title: 'S',
        focus: [],
        status: 'open',
      },
    ],
  });
  const ask = (input: Record<string, unknown>) =>
    w.as('ibis').send(GetPracticeScopeQuery, { kidId: KID, subjectId: 'ma', ...input });
  assert.deepEqual(await ask({ stepId: 's-one' }), ['tp-y']);
  assert.deepEqual(await ask({ stepId: 's-mixed' }), ['tp-z', 'tp-y']);
  assert.deepEqual(await ask({ goalId: 'g-z' }), ['tp-z', 'tp-y']);
  assert.deepEqual(await ask({ topicId: 'tp-old' }), ['tp-z']);
  assert.equal(await ask({}), undefined);
  await assert.rejects(ask({ stepId: 's-x' }), /^Error: Unknown step s-x for subject ma\.$/);
  await assert.rejects(
    ask({ topicId: 'tp-f' }),
    /Unknown topic tp-f for subject ma\. Use a topic id of this subject from get_overview, or leave topicId out\./,
  );
});
