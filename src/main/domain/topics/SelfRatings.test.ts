import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SelfRatings } from './SelfRatings.ts';

const topics = [{ id: 'tp-a' }, { id: 'tp-b' }, { id: 'tp-old', mergedInto: 'tp-a' }];

test('a rating belongs to the topic and keeps the day it was given', () => {
  const ratings = SelfRatings.restore('kid-1', {});
  const saved = ratings.rate({ 'tp-a': 'known', 'tp-b': 'unsure' }, '2026-12-15', topics, ['tp-a', 'tp-b']);
  assert.deepEqual(saved, { 'tp-a': 'known', 'tp-b': 'unsure' });
  assert.deepEqual(ratings.of(topics, 'tp-a'), { level: 'known', date: '2026-12-15' });
  assert.deepEqual(ratings.toFiles().ratings['tp-b'], { level: 'unsure', date: '2026-12-15' });
});

test('a rating given under a merged topic goes to the topic that took it over', () => {
  const ratings = SelfRatings.restore('kid-1', {});
  assert.deepEqual(ratings.rate({ 'tp-old': 'new' }, '2026-12-15', topics, ['tp-a']), { 'tp-a': 'new' });
  const old = SelfRatings.restore('kid-1', { 'tp-old': { level: 'unsure', date: '2026-12-01' } });
  assert.deepEqual(old.of(topics, 'tp-a'), { level: 'unsure', date: '2026-12-01' });
});

test('unknown levels and topics that were not asked are dropped', () => {
  const ratings = SelfRatings.restore('kid-1', {});
  assert.deepEqual(ratings.rate({ 'tp-a': 'super', 'tp-b': 'known', nope: 'new' }, '2026-12-15', topics, ['tp-a']), {});
  assert.deepEqual(ratings.toFiles().ratings, {});
});
