import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic, topicDeps } from '../../../../../test/fakes/topics.ts';
import { GetTopicsQueryHandler } from './GetTopics.ts';

test('GetTopics: every id leads to its live topic, merged ones drop out of live, a cycle leads nowhere', async () => {
  const w = topicDeps();
  w.topics.topics.push(
    topic('tp-a', 'fr', { mergedInto: 'tp-b' }),
    topic('tp-b', 'fr', { mergedInto: 'tp-c' }),
    topic('tp-c'),
    topic('loop1', 'fr', { mergedInto: 'loop2' }),
    topic('loop2', 'fr', { mergedInto: 'loop1' }),
  );
  const view = await new GetTopicsQueryHandler(w.topicDeps).handle({ kidId: 'kim' });
  assert.equal(view.all.length, 5);
  assert.deepEqual(
    view.live.map((t) => t.id),
    ['tp-c'],
  );
  assert.deepEqual(view.liveId, { 'tp-a': 'tp-c', 'tp-b': 'tp-c', 'tp-c': 'tp-c' });
});
