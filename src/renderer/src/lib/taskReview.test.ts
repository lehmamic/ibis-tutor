import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task } from '../../../shared/views/content.ts';
import type { InboxJob } from '../../../shared/views/material.ts';
import { checkText, needsReview, questionText, reviewOrder } from './taskReview.ts';

const task = (topic: string, reading?: Task['reading']): Omit<Task, 'id' | 'subject'> => ({
  topic,
  level: 1,
  kind: 'number',
  question: [topic],
  solutions: ['1'],
  explain: '',
  hint: '',
  ...(reading ? { reading } : {}),
});

test('parents see unsure readings first, then inferred ones, then tasks without a check, each group in its order', () => {
  const tasks = [
    task('a', 'clear'),
    task('b'),
    task('c', 'inferred'),
    task('d', 'unsure'),
    task('e', 'clear'),
    task('f', 'unsure'),
  ];
  const order = reviewOrder(tasks, [1, 3]);
  assert.deepEqual(
    order.map((i) => i.task.topic),
    ['d', 'f', 'c', 'b', 'a', 'e'],
  );
  assert.deepEqual(
    order.filter((i) => i.unchecked).map((i) => i.task.topic),
    ['d', 'b'],
  );
});

test('the check says its way and whether a script did it', () => {
  assert.equal(checkText({ way: 'substitute', result: '1', script: true }), 'eingesetzt, mit Skript');
  assert.equal(checkText({ way: 'reverse', result: '1' }), 'Umkehrrechnung, ohne Skript');
  assert.equal(checkText({ way: 'secondWay', result: '1' }), 'zweiter Weg, ohne Skript');
  assert.equal(checkText(undefined), 'ohne Prüfung');
});

test('a question reads as one text', () => {
  assert.equal(questionText(['Was ist ', { big: '3 · 4' }, '?']), 'Was ist 3 · 4?');
});

test('a waiting job with an unsure reading or an unchecked solution needs a review before the approval', () => {
  const job = (
    reading: Task['reading'],
    over: Partial<InboxJob> = {},
  ): Pick<InboxJob, 'status' | 'result' | 'unchecked'> => ({
    status: 'waiting',
    result: { summary: '', kind: 'textbook', words: [], tasks: [task('a', reading)], stumblingBlocks: [], goals: [] },
    ...over,
  });
  assert.equal(needsReview(job('unsure')), true);
  assert.equal(needsReview(job('clear', { unchecked: [0] })), true);
  assert.equal(needsReview(job('inferred', { unchecked: [] })), false);
  assert.equal(needsReview(job('clear')), false);
  assert.equal(needsReview(job('unsure', { status: 'approved' })), false);
  assert.equal(needsReview({ status: 'waiting' }), false);
});
