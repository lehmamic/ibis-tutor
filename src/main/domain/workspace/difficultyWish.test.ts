import assert from 'node:assert/strict';
import { test } from 'node:test';

import { feedbackNote } from '../../../../test/fakes/sheetFeedback.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { difficultyWishes, unfitItems } from './difficultyWish.ts';

const topics = [topic('tp-a'), topic('tp-b'), topic('tp-old', 'fr', { mergedInto: 'tp-a' }), topic('tp-m', 'ma')];
const said = (reason: 'tooHard' | 'tooEasy', created: string, topicId?: string) =>
  feedbackNote({ id: created, created, topicId }, { reason, level: 3 });

test('the newest wish per topic counts, also from a merged topic, and old ones stop counting', () => {
  const notes = [said('tooEasy', '2026-12-05', 'tp-a'), said('tooHard', '2026-12-04', 'tp-old')];
  assert.deepEqual(difficultyWishes(notes, topics, '2026-12-01').get('tp-a'), { wish: 'harder', level: 3 });
  assert.equal(difficultyWishes(notes, topics, '2026-12-06').size, 0);
});

test('a wish without a topic counts for every topic of its subject', () => {
  assert.deepEqual(
    [...difficultyWishes([said('tooHard', '2026-12-05')], topics, '2026-12-01').keys()],
    ['tp-a', 'tp-b'],
  );
});

test('too hard puts back the level and above, too easy the level and below', () => {
  const items = [2, 3, 4].map((level) => ({ id: `t${level}`, level, topicId: 'tp-a' }));
  const unfit = (wish: 'easier' | 'harder') => [...unfitItems(items, topics, new Map([['tp-a', { wish, level: 3 }]]))];
  assert.deepEqual(unfit('easier'), ['t3', 't4']);
  assert.deepEqual(unfit('harder'), ['t2', 't3']);
  assert.equal(
    unfitItems([{ id: 'w', topicId: 'tp-a' }], topics, new Map([['tp-a', { wish: 'easier', level: 3 }]])).size,
    0,
  );
});
