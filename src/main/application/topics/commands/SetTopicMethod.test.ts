import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sampleMethod } from '../../../../../test/fakes/methods.ts';
import { topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { SetTopicMethodCommand } from './SetTopicMethod.ts';

const choice = { kidId: 'kim', topicId: 'tp-a', method: sampleMethod.id };

test('the parents choose the method of a topic and Ibis hears about it', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'));
  w.actor.parentsOpen = true;
  const set = await w.as('kid').send(SetTopicMethodCommand, choice);
  assert.deepEqual([set.method, set.methodBy], [sampleMethod.id, 'parents']);
  assert.equal(w.topics.topics[0].method, sampleMethod.id);
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['TopicMethodChanged'],
  );
});

test('without the password and with an unknown method nothing changes', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a'));
  await assert.rejects(w.as('kid').send(SetTopicMethodCommand, choice));
  w.actor.parentsOpen = true;
  await assert.rejects(w.as('kid').send(SetTopicMethodCommand, { ...choice, method: 'nope' }), /Lernmethode/);
  assert.equal(w.topics.topics[0].method, undefined);
  assert.deepEqual(w.told(), []);
});
