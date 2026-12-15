import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type BlockHistory, type StumblingBlock, topicStumblingBlocks } from '../methods/stumblingBlocks.ts';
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
  assert.deepEqual([s.reason, s.kind, s.supersedes, s.label], ['supersede', 'wobbling', 'LR-0003', 'Akzent']);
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

test('an active «wobbling» record is never superseded by another «wobbling» one', () => {
  const fresh = change({ after: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } } });
  assert.deepEqual(recordSuggestions([fresh], [record({ kind: 'wobbling' })]), []);
});

test('«understood» and «misconception corrected» replace the active «wobbling» record of the topic', () => {
  const wobbling = record({ number: 5, kind: 'wobbling' });
  const secure = change({ after: { phase: 'maintain', blocks: none } });
  assert.deepEqual(
    recordSuggestions([secure], [wobbling]).map((s) => [s.reason, s.supersedes]),
    [['understood', 'LR-0005']],
  );
  const overcome = change({
    before: { phase: 'consolidate', blocks: { active: [block('Akzent')], cleared: [] } },
    after: {
      phase: 'consolidate',
      blocks: {
        active: [],
        cleared: [{ label: 'Akzent', source: 'practice', since: '2026-12-03', evidence: [right('2026-12-05')] }],
      },
    },
  });
  assert.deepEqual(
    recordSuggestions([overcome], [wobbling]).map((s) => [s.reason, s.supersedes]),
    [['misconceptionCorrected', 'LR-0005']],
  );
  assert.equal(
    recordSuggestions([secure], [record({ number: 5, kind: 'wobbling', topicIds: ['tp-b'] })])[0].supersedes,
    undefined,
  );
});

test('one active «wobbling» record is replaced by one suggestion only, «understood» first', () => {
  const wobbling = record({ number: 5, kind: 'wobbling' });
  const cleared = (label: string) => ({
    label,
    source: 'practice' as const,
    since: '2026-12-03',
    evidence: [right('2026-12-05')],
  });
  const both = change({
    before: { phase: 'consolidate', blocks: { active: [block('Akzent'), block('Artikel')], cleared: [] } },
    after: { phase: 'maintain', blocks: { active: [], cleared: [cleared('Akzent'), cleared('Artikel')] } },
  });
  assert.deepEqual(
    recordSuggestions([both], [wobbling]).map((s) => [s.reason, s.label, s.supersedes]),
    [
      ['misconceptionCorrected', 'Akzent', undefined],
      ['misconceptionCorrected', 'Artikel', undefined],
      ['understood', undefined, 'LR-0005'],
    ],
  );
  const twoBlocks = change({
    before: both.before,
    after: { phase: 'consolidate', blocks: both.after.blocks },
  });
  assert.deepEqual(
    recordSuggestions([twoBlocks], [wobbling]).map((s) => s.supersedes),
    ['LR-0005', undefined],
  );
});

test('a sheet block without answers that carry its label suggests neither «misconception corrected» nor a lesson', () => {
  const seeds = [{ label: 'Übertrag', since: '2026-12-02' }];
  const wrongLater = (date: string) => ({ itemId: 't1', correct: false, date });
  const answers = [
    ...Array.from({ length: 5 }, () => ({ itemId: 't1', correct: true, date: '2026-12-03' })),
    wrongLater('2026-12-04'),
    wrongLater('2026-12-05'),
    wrongLater('2026-12-06'),
  ];
  const sheet = change({
    before: { phase: 'consolidate', blocks: topicStumblingBlocks([], seeds) },
    after: { phase: 'consolidate', blocks: topicStumblingBlocks(answers, seeds) },
  });
  assert.deepEqual(recordSuggestions([sheet], []), []);
});
