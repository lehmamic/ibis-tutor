import assert from 'node:assert/strict';
import { test } from 'node:test';

import { UNSPECIFIC_TAG } from '../practice/checkAnswer.ts';
import { answerLabel, type BlockAnswer, CLEAR_STREAK, topicStumblingBlocks } from './stumblingBlocks.ts';

const wrong = (itemId: string, date: string, label = 'Akzent'): BlockAnswer => ({
  itemId,
  correct: false,
  date,
  label,
});
const right = (itemId: string, date: string): BlockAnswer => ({ itemId, correct: true, date });
const rights = (itemId: string, date: string, n = CLEAR_STREAK) => Array.from({ length: n }, () => right(itemId, date));

test('the same label three times on two days forms a block of the topic', () => {
  const { active } = topicStumblingBlocks([
    wrong('w1', '2026-12-01'),
    wrong('w2', '2026-12-01'),
    wrong('w1', '2026-12-02'),
  ]);
  assert.deepEqual(active, [
    { label: 'Akzent', source: 'practice', n: 3, days: 2, since: '2026-12-02', stuck: false, itemIds: ['w1', 'w2'] },
  ]);
});

test('two mistakes, or three on one day, form no block', () => {
  assert.deepEqual(topicStumblingBlocks([wrong('w1', '2026-12-01'), wrong('w1', '2026-12-02')]).active, []);
  const oneDay = [wrong('w1', '2026-12-01'), wrong('w2', '2026-12-01'), wrong('w3', '2026-12-01')];
  assert.deepEqual(topicStumblingBlocks(oneDay).active, []);
});

test('five right answers in a row to the matching items clear the block, other items do not', () => {
  const formed = [wrong('w1', '2026-12-01'), wrong('w1', '2026-12-01'), wrong('w1', '2026-12-02')];
  assert.equal(topicStumblingBlocks([...formed, ...rights('other', '2026-12-03')]).active.length, 1);
  const { active, cleared } = topicStumblingBlocks([...formed, ...rights('w1', '2026-12-03')]);
  assert.deepEqual(active, []);
  assert.equal(cleared[0].label, 'Akzent');
  assert.equal(cleared[0].evidence.length, CLEAR_STREAK);
  const broken = [...formed, ...rights('w1', '2026-12-03', 4), wrong('w1', '2026-12-03'), right('w1', '2026-12-03')];
  assert.equal(topicStumblingBlocks(broken).active.length, 1);
});

test('a cleared block comes back only when the rule holds again after the clearing', () => {
  const formed = [wrong('w1', '2026-12-01'), wrong('w1', '2026-12-01'), wrong('w1', '2026-12-02')];
  const cleared = [...formed, ...rights('w1', '2026-12-03')];
  assert.deepEqual(topicStumblingBlocks([...cleared, wrong('w1', '2026-12-04'), wrong('w1', '2026-12-04')]).active, []);
  const again = [...cleared, wrong('w1', '2026-12-04'), wrong('w1', '2026-12-04'), wrong('w1', '2026-12-05')];
  assert.equal(topicStumblingBlocks(again).active[0]?.since, '2026-12-05');
});

test('a block with three more mistakes on later days is stuck', () => {
  const formed = [wrong('w1', '2026-12-01'), wrong('w1', '2026-12-01'), wrong('w1', '2026-12-02')];
  assert.equal(
    topicStumblingBlocks([...formed, wrong('w1', '2026-12-02'), wrong('w1', '2026-12-02')]).active[0].stuck,
    false,
  );
  const later = [
    ...formed,
    wrong('w1', '2026-12-03'),
    right('w1', '2026-12-03'),
    wrong('w1', '2026-12-04'),
    wrong('w1', '2026-12-05'),
  ];
  assert.equal(topicStumblingBlocks(later).active[0].stuck, true);
});

test('a block from a worksheet photo is active from the photo; answers without its label neither clear it nor make it stuck', () => {
  const seeds = [{ label: 'Übertrag', since: '2026-12-02T10:00:00.000Z' }];
  const open = { label: 'Übertrag', source: 'sheet', n: 0, days: 0, since: '2026-12-02', stuck: false, itemIds: [] };
  assert.deepEqual(topicStumblingBlocks([], seeds).active, [open]);
  const unrelated = [
    ...rights('t1', '2026-12-03'),
    wrong('t1', '2026-12-04', 'Plus'),
    wrong('t1', '2026-12-05', 'Plus'),
    wrong('t1', '2026-12-06', 'Plus'),
  ];
  const { active, cleared } = topicStumblingBlocks(unrelated, seeds);
  assert.deepEqual(
    active.filter((b) => b.source === 'sheet'),
    [open],
  );
  assert.deepEqual(cleared, []);
});

test('a block from a worksheet photo clears after five right answers to the items whose answers later carry its label', () => {
  const seeds = [{ label: 'Übertrag', since: '2026-12-02' }];
  const answers = [...rights('t1', '2026-12-03'), wrong('t2', '2026-12-03', 'Übertrag'), ...rights('t2', '2026-12-04')];
  const { active, cleared } = topicStumblingBlocks(answers, seeds);
  assert.deepEqual(active, []);
  assert.deepEqual(
    [cleared[0].source, cleared[0].evidence.map((a) => a.itemId)],
    ['sheet', ['t2', 't2', 't2', 't2', 't2']],
  );
});

test('only a diagnosis gives a label in maths, form tags never give one', () => {
  const diagnosis = { label: 'regrouping', step: '3 + 9 = 11' } as const;
  assert.equal(answerLabel({ correct: false, tag: 'Plus', diagnosis }, true), 'Übertrag');
  assert.equal(answerLabel({ correct: false, tag: 'Plus' }, true), undefined);
  assert.equal(answerLabel({ correct: false, diagnosis: { label: 'other', step: 'x' } }, true), undefined);
  assert.equal(answerLabel({ correct: false, tag: 'Artikel' }, false), 'Artikel');
  assert.equal(answerLabel({ correct: false, tag: 'Form: œ' }, false), undefined);
  assert.equal(answerLabel({ correct: false, tag: 'Leerschlag' }, false), undefined);
  assert.equal(answerLabel({ correct: true, tag: 'Artikel' }, false), undefined);
});

test('the fallback tags of a wrong answer give no label: the unspecific tag and the name of the topic', () => {
  assert.equal(answerLabel({ correct: false, tag: UNSPECIFIC_TAG }, false), undefined);
  assert.equal(answerLabel({ correct: false, tag: 'Familie', topic: 'Familie' }, false), undefined);
  assert.equal(answerLabel({ correct: false, tag: 'Familie' }, false, 'Familie'), undefined);
  assert.equal(answerLabel({ correct: false, tag: 'Akzent', topic: 'Familie' }, false, 'Familie'), 'Akzent');
});
