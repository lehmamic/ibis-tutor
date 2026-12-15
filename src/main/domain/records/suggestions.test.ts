import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { BlockHistory, StumblingBlock } from '../methods/stumblingBlocks.ts';
import { recordSuggestions, type TopicChange } from './suggestions.ts';
import type { LearningRecord } from './types.ts';

const block = (label: string, over: Partial<StumblingBlock> = {}): StumblingBlock => ({
  label,
  source: 'practice',
  n: 3,
  days: 2,
  since: '2026-12-03',
  stuck: false,
  itemIds: ['w1'],
  ...over,
});
const none: BlockHistory = { active: [], cleared: [] };
const right = (date: string) => ({ itemId: 'w1', correct: true, date });

const change = (over: Partial<TopicChange> = {}): TopicChange => ({
  subjectId: 'fr',
  topicId: 'tp-a',
  topic: 'Familie',
  before: { phase: 'consolidate', blocks: none },
  after: { phase: 'consolidate', blocks: none },
  firstTry: [],
  ...over,
});

const record = (over: Partial<LearningRecord>): LearningRecord => ({
  number: 3,
  subject: 'fr',
  topicIds: ['tp-a'],
  kind: 'understood',
  title: 'Sicher',
  text: 'Kann es.',
  created: '2026-12-01T08:00:00.000Z',
  by: 'ibis',
  ...over,
});

test('nothing changed: no suggestion, so no record without evidence', () => {
  assert.deepEqual(recordSuggestions([change()], []), []);
});

test('an overcome block suggests «misconception corrected» with the right answers as evidence', () => {
  const evidence = [
    right('2026-12-05'),
    right('2026-12-05'),
    right('2026-12-06'),
    right('2026-12-06'),
    right('2026-12-06'),
  ];
  const [s] = recordSuggestions(
    [
      change({
        before: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } },
        after: {
          phase: 'consolidate',
          blocks: { active: [], cleared: [{ label: 'Akzent', source: 'practice', since: '2026-12-03', evidence }] },
        },
      }),
    ],
    [],
  );
  assert.equal(s.reason, 'misconceptionCorrected');
  assert.equal(s.kind, 'misconceptionCorrected');
  assert.deepEqual(s.itemIds, ['w1']);
  assert.match(s.evidence, /«Akzent» since 2026-12-03.*5 right answers in a row \(2026-12-05, 2026-12-06\)/);
});

test('the end of the overview suggests prior knowledge with the items right at the first try', () => {
  const [s] = recordSuggestions([change({ before: { phase: 'overview', blocks: none }, firstTry: ['w1', 't2'] })], []);
  assert.deepEqual([s.reason, s.kind, s.itemIds], ['priorKnowledge', 'priorKnowledge', ['w1', 't2']]);
  assert.deepEqual(recordSuggestions([change({ before: { phase: 'overview', blocks: none } })], []), []);
});

test('a topic that became secure suggests «understood», once', () => {
  const secure = change({ after: { phase: 'maintain', blocks: none } });
  assert.equal(recordSuggestions([secure], [])[0].reason, 'understood');
  assert.deepEqual(recordSuggestions([secure], [record({ kind: 'understood' })]), []);
});

test('a new block in a topic an active record calls secure suggests to supersede it', () => {
  const fresh = change({ after: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } } });
  const [s] = recordSuggestions([fresh], [record({ kind: 'priorKnowledge' })]);
  assert.deepEqual([s.reason, s.kind, s.supersedes, s.label], ['supersede', 'priorKnowledge', 'LR-0003', 'Akzent']);
  const older = record({ created: '2026-12-04T08:00:00.000Z' });
  assert.deepEqual(recordSuggestions([fresh], [older]), [], 'the record is newer than the block');
  const known = change({
    before: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } },
    after: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } },
  });
  assert.deepEqual(recordSuggestions([known], [record({})]), [], 'only when the block is new');
  assert.deepEqual(recordSuggestions([fresh], [record({ topicIds: ['tp-b'] })]), []);
});

test('a block that stays despite practice suggests a lesson, not a record', () => {
  const stuck = change({
    after: { phase: 'consolidate', blocks: { active: [block('Akzent', { stuck: true })], cleared: [] } },
  });
  const [s] = recordSuggestions([stuck], []);
  assert.deepEqual([s.reason, s.kind, s.label], ['lesson', undefined, 'Akzent']);
});
