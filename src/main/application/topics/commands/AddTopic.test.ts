// AddTopic.test.ts – Adding a topic through the mediator, against in-memory repositories and content.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topicMediator } from '../../../../../test/fakes/topics.ts';
import { KidError } from '../../../domain/KidError.ts';
import { AddTopicCommand } from './AddTopic.ts';

const KID = 'kim';

test("AddTopic: the kid's topic is saved and told; a broken name or a gone subject is refused in German", async () => {
  const w = topicMediator();
  await assert.rejects(
    w.as('kid').send(AddTopicCommand, { kidId: KID, subjectId: 'fr', name: '  ' }),
    (e) => e instanceof KidError && /Namen/.test(e.message),
  );
  await assert.rejects(
    w.as('kid').send(AddTopicCommand, { kidId: KID, subjectId: 'de', name: 'X' }),
    /Fach gibt es nicht mehr/,
  );
  const t = await w.as('kid').send(AddTopicCommand, { kidId: KID, subjectId: 'fr', name: 'Unité 3' });
  assert.deepEqual(
    w.topics.topics.map((x) => x.name),
    ['Unité 3'],
  );
  assert.deepEqual(w.told(), [{ type: 'TopicAdded', topicId: t.id, name: 'Unité 3', subject: 'fr' }]);
  assert.deepEqual(
    w.locks.taken,
    ['kim/content', 'kim/plan', 'kim/content', 'kim/plan', 'kim/content', 'kim/plan'],
    'a topic change takes the content lock first',
  );
});
