import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sheetTaskTopics, sheetTopic } from './sheetTopic.ts';

const topics = [
  { id: 'tp-a', subject: 'fr' },
  { id: 'tp-old', subject: 'fr', mergedInto: 'tp-a' },
  { id: 'tp-b', subject: 'fr' },
  { id: 'tp-m', subject: 'ma' },
];

test("a sheet's topic: the one all its tasks come from now; a sheet whose tasks are gone, the one it was made with", () => {
  const now = [{ id: 't-1', topicId: 'tp-b' }, { id: 't-2', topicId: 'tp-a' }, { id: 't-3' }];
  const copy = (id: string, topicId?: string) => ({ id, ...(topicId ? { topicId } : {}) });
  assert.deepEqual(
    sheetTaskTopics({ tasks: [copy('t-1', 'tp-a'), copy('t-1~w1', 'tp-a'), copy('t-9', 'tp-a')] }, now),
    ['tp-b', 'tp-b', 'tp-a'],
  );
  assert.equal(
    sheetTopic(topics, { topicId: 'tp-a', tasks: [copy('t-1', 'tp-a'), copy('t-1~w2', 'tp-a')] }, now)?.id,
    'tp-b',
  );
  assert.equal(sheetTopic(topics, { tasks: [copy('t-2', 'tp-old'), copy('t-3')] }, now), undefined);
  assert.equal(
    sheetTopic(topics, { topicId: 'tp-old', tasks: [copy('t-gone')] }, now)?.id,
    'tp-a',
    'all gone: the topic it was made with (merged ids lead on)',
  );
});
