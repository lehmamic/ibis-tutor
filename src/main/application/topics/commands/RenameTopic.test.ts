// RenameTopic.test.ts – Renaming a topic and setting its status through the mediator.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { RenameTopicCommand } from './RenameTopic.ts';
import { SetTopicStatusCommand } from './SetTopicStatus.ts';

const KID = 'kim';

test('RenameTopic and SetTopicStatus: one event each, a broken id is a topic that is not there', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a', 'ma', { name: 'Brüche', fromMaterial: true }));
  await assert.rejects(
    w.as('kid').send(RenameTopicCommand, { kidId: KID, topicId: '../x', name: 'x' }),
    /Dieses Thema gibt es nicht\./,
  );
  const renamed = await w.as('kid').send(RenameTopicCommand, { kidId: KID, topicId: 'tp-a', name: 'Dezimalzahlen' });
  assert.equal(renamed.name, 'Dezimalzahlen');
  assert.equal(w.topics.topics[0].fromMaterial, undefined);
  await assert.rejects(
    w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: 'tp-a', status: 'old' }),
    /«aktuell» oder «abgeschlossen»/,
  );
  await w.as('kid').send(SetTopicStatusCommand, { kidId: KID, topicId: 'tp-a', status: 'done' });
  assert.equal(w.topics.topics[0].status, 'done');
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['TopicRenamed', 'TopicStatusChanged'],
  );
});
