// Topic.test.ts – The topic helpers of the domain and the window's helpers in shared/views/topics.ts agree.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic } from '../../../../test/fakes/topics.ts';
import { canonicalTopic, cleanTopicName, sameName as sharedSameName } from '../../../shared/views/topics.ts';
import { canonical, cleanName, sameName } from './Topic.ts';

test("the domain helpers and the window's helpers in shared/topics.ts agree", () => {
  const names = ['Unité', 'unite', 'UNITÉ 2', 'Brüche', 'Bruche', '  Dezimal   zahlen ', 'x'.repeat(50), ''];
  for (const a of names) {
    assert.equal(cleanName(a), cleanTopicName(a), a);
    for (const b of names) assert.equal(sameName(a, b), sharedSameName(a, b), `${a} / ${b}`);
  }
  const topics = [
    topic('a', 'fr', { mergedInto: 'b' }),
    topic('b', 'fr', { mergedInto: 'c' }),
    topic('c'),
    topic('loop1', 'fr', { mergedInto: 'loop2' }),
    topic('loop2', 'fr', { mergedInto: 'loop1' }),
  ];
  for (const id of ['a', 'b', 'c', 'loop1', 'missing', undefined])
    assert.equal(canonical(topics, id)?.id, canonicalTopic(topics, id)?.id, String(id));
});
