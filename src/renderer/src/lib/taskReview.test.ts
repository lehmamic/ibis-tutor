import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task, TaskCheck } from '../../../shared/views/content.ts';
import type { InboxJob } from '../../../shared/views/material.ts';
import { checkNote, listeningTexts, needsReview, questionText, reviewOrder } from './taskReview.ts';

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
  const note = (check: TaskCheck) => checkNote({ check }, false);
  assert.equal(note({ way: 'substitute', result: '1', script: true }), 'Lösung geprüft: eingesetzt, mit Skript');
  assert.equal(note({ way: 'reverse', result: '1' }), 'Lösung geprüft: Umkehrrechnung, ohne Skript');
  assert.equal(note({ way: 'secondWay', result: '1' }), 'Lösung geprüft: zweiter Weg, ohne Skript');
});

test('an unchecked solution says so, also when it has a check that disagrees; a task that needs none says nothing', () => {
  assert.equal(checkNote({ check: { way: 'reverse', result: '7' } }, true), 'Lösung ohne Prüfung');
  assert.equal(checkNote({}, true), 'Lösung ohne Prüfung');
  assert.equal(checkNote({}, false), '');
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

test('the questions of one listening text stay together and keep their doubts', () => {
  const listen = (textId?: string) => ({
    lang: 'fr-FR',
    lines: [{ text: 'Il pleut.' }],
    ...(textId ? { textId } : {}),
  });
  const tasks = [
    { ...task('a'), listen: listen('a') },
    task('b'),
    { ...task('c', 'unsure'), listen: listen('a') },
    { ...task('d'), listen: listen() },
  ];
  const texts = listeningTexts(reviewOrder(tasks, [0]));
  assert.deepEqual(
    texts.map((t) => t.items.map((i) => [i.task.topic, i.unchecked])),
    [
      [
        ['c', false],
        ['a', true],
      ],
      [['d', false]],
    ],
  );
});
