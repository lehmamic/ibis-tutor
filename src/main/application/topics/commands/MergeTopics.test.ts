import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { addMaterial, topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { MergeTopicsCommand } from './MergeTopics.ts';

const KID = 'kim';

test("MergeTopics: content, goals and steps follow in the same command; Ibis' merge is no news for Ibis", async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'), topic('tp-b'));
  addMaterial(w.content, 'm-1', 'fr', 'tp-a');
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
    ],
  });
  const done = await w.as('kid').send(MergeTopicsCommand, { kidId: KID, topicId: 'tp-a', intoId: 'tp-b' });
  assert.equal(done.into.id, 'tp-b');
  assert.equal(w.topics.topics.find((t) => t.id === 'tp-a')!.mergedInto, 'tp-b');
  assert.equal(w.content.tasks[0].topicId, 'tp-b');
  assert.equal(w.content.jobs[0].topicId, 'tp-b');
  assert.deepEqual(w.goals.of(KID).goals[0].topicIds, ['tp-b']);
  assert.equal(w.goals.of(KID).plan[0].topicId, 'tp-b');
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['TopicMerged'],
  );
  w.topics.topics.push(topic('tp-c'));
  await w.as('ibis').send(MergeTopicsCommand, { kidId: KID, topicId: 'tp-c', intoId: 'tp-b' });
  assert.equal(w.told().length, 1);
  await assert.rejects(
    w.as('kid').send(MergeTopicsCommand, { kidId: KID, topicId: 'tp-b', intoId: 'tp-c' }),
    /sich selbst/,
  );
});

test('MergeTopics: a running job keeps its file, the runner saves it later', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'), topic('tp-b'));
  addMaterial(w.content, 'm-1', 'fr', 'tp-a', 'running');
  const before = structuredClone(w.content.jobRepository.files.get('job-m-1'));
  await w.as('kid').send(MergeTopicsCommand, { kidId: KID, topicId: 'tp-a', intoId: 'tp-b' });
  assert.deepEqual(w.content.jobRepository.files.get('job-m-1'), before);
});
