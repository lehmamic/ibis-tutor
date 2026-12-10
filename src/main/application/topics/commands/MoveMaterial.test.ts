import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { addMaterial, topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { MoveMaterialCommand } from './MoveMaterial.ts';

const KID = 'kim';

test('MoveMaterial: the empty topic Ibis made goes away, or into the target when a goal is about it', async () => {
  const w = topicMediator();
  w.topics.topics.push(
    topic('tp-ibis', 'fr', { fromMaterial: true }),
    topic('tp-kid', 'fr', { status: 'done' }),
    topic('tp-ma', 'ma'),
  );
  addMaterial(w.content, 'm-1', 'fr', 'tp-ibis');
  await assert.rejects(
    w.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-1', topicId: 'tp-ma' }),
    /anderen Fach/,
  );
  await assert.rejects(
    w.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-x', topicId: 'tp-kid' }),
    /Material gibt es nicht mehr/,
  );
  await w.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-1', topicId: 'tp-kid' });
  assert.deepEqual(
    w.topics.topics.map((t) => t.id),
    ['tp-kid', 'tp-ma'],
    'the empty topic of Ibis is removed',
  );
  assert.equal(w.topics.topics[0].status, 'active', 'approved material moved in: current again');
  assert.equal(w.content.tasks[0].topicId, 'tp-kid');
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['MaterialMoved', 'TopicRemoved'],
  );

  const chosen = topicMediator();
  chosen.topics.topics.push(topic('tp-ibis', 'fr', { fromMaterial: true }), topic('tp-kid'));
  addMaterial(chosen.content, 'm-1', 'fr', 'tp-ibis');
  chosen.goals.seed(KID, {
    goals: [
      {
        id: 'g-1',
        title: 'G',
        subject: 'fr',
        kind: 'topic',
        topics: [],
        topicIds: ['tp-ibis'],
        status: 'active',
        created: TODAY,
      },
    ],
  });
  await chosen.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-1', topicId: 'tp-kid' });
  assert.equal(chosen.topics.topics[0].mergedInto, 'tp-kid');
  assert.deepEqual(chosen.goals.of(KID).goals[0].topicIds, ['tp-kid'], 'the goal follows TopicMerged');
  assert.deepEqual(
    chosen.told().map((e) => e.type),
    ['MaterialMoved', 'TopicMerged'],
  );

  const running = topicMediator();
  running.topics.topics.push(topic('tp-a'), topic('tp-b'));
  addMaterial(running.content, 'm-1', 'fr', 'tp-a', 'running');
  await assert.rejects(
    running.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-1', topicId: 'tp-b' }),
    /liest dieses Material noch/,
  );
});

test('MoveMaterial: moving material to the topic it is already in changes nothing', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-ibis', 'fr', { fromMaterial: true }));
  addMaterial(w.content, 'm-1', 'fr', 'tp-ibis', 'waiting');
  await w.as('kid').send(MoveMaterialCommand, { kidId: KID, materialId: 'm-1', topicId: 'tp-ibis' });
  assert.deepEqual(
    w.topics.topics.map((t) => t.id),
    ['tp-ibis'],
  );
  assert.equal(w.content.jobs[0].topicId, 'tp-ibis');
  assert.deepEqual(w.told(), []);
});
