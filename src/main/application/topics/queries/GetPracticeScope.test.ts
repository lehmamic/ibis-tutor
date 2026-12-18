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
        scope: { topicIds: ['tp-old', 'tp-y'] },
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
  assert.deepEqual(await ask({ stepId: 's-one' }), { topicIds: ['tp-y'], listening: false });
  assert.deepEqual(await ask({ stepId: 's-mixed' }), { topicIds: ['tp-z', 'tp-y'], listening: false });
  assert.deepEqual(await ask({ goalId: 'g-z' }), { topicIds: ['tp-z', 'tp-y'], listening: false });
  assert.deepEqual(await ask({ topicId: 'tp-old' }), { topicIds: ['tp-z'] });
  assert.equal(await ask({}), undefined);
  await assert.rejects(ask({ stepId: 's-x' }), /^Error: Unknown step s-x for subject ma\.$/);
  await assert.rejects(
    ask({ topicId: 'tp-f' }),
    /Unknown topic tp-f for subject ma\. Use a topic id of this subject from get_overview, or leave topicId out\./,
  );
  await assert.rejects(ask({ goalId: 'g-x' }), /Goal g-x is not a goal of subject ma\. Use a goalId from get_overview/);
  await assert.rejects(
    ask({ stepId: 's-one', topicId: 'tp-z' }),
    /Step s-one practises the topics \[tp-y\], not tp-z\. Leave topicId out or use one of them\./,
  );
  assert.deepEqual(await ask({ stepId: 's-mixed', topicId: 'tp-y' }), { topicIds: ['tp-z', 'tp-y'], listening: false });
  assert.deepEqual(
    await ask({ stepId: 's-one', goalId: 'g-x' }),
    { topicIds: ['tp-y'], listening: false },
    "the step's goal wins",
  );
});

test("GetPracticeScope: a topic narrows a goal's scope and never lifts its limit", async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-z', 'ma'), topic('tp-y', 'ma'), topic('tp-x', 'ma'));
  const limit = { text: 'nur Blatt 1', materialIds: ['m-1'] };
  const goal = { title: 'Z', subject: 'ma', kind: 'topic' as const, status: 'active' as const, created: TODAY };
  w.goals.seed(KID, {
    goals: [
      { ...goal, id: 'g-topics', scope: { topicIds: ['tp-z', 'tp-y'], limit } },
      { ...goal, id: 'g-subject', scope: { topicIds: [], limit } },
    ],
  });
  const ask = (goalId: string, topicId: string) =>
    w.as('ibis').send(GetPracticeScopeQuery, { kidId: KID, subjectId: 'ma', goalId, topicId });
  const narrowed = { topicIds: ['tp-z'], limit: { materialIds: ['m-1'] }, listening: false };
  assert.deepEqual(await ask('g-topics', 'tp-z'), narrowed);
  assert.deepEqual(await ask('g-subject', 'tp-z'), narrowed);
  await assert.rejects(ask('g-topics', 'tp-x'), /Goal g-topics practises the topics \[tp-z, tp-y\], not tp-x/);
});
