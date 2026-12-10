import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { SetTopicStatusCommand } from './SetTopicStatus.ts';

const KID = 'kim';

test('a topic is set to done and back to active, one event each', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'));
  const done = await w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: 'tp-a', status: 'done' });
  assert.equal(done.status, 'done');
  const active = await w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: 'tp-a', status: 'active' });
  assert.equal(active.status, 'active');
  assert.equal(w.topics.topics[0].status, 'active');
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['TopicStatusChanged', 'TopicStatusChanged'],
  );
});

test('another status and a broken topic id are refused', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'));
  await assert.rejects(
    w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: 'tp-a', status: 'old' }),
    /«aktuell» oder «abgeschlossen»/,
  );
  await assert.rejects(
    w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: '../x', status: 'done' }),
    /Dieses Thema gibt es nicht\./,
  );
  assert.equal(w.told().length, 0);
});
