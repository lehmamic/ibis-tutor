import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeTask } from '../../domain/practice/types.ts';
import { putTask } from './showTask.ts';

const choice: PracticeTask = {
  id: 't-1',
  subject: 'fr',
  topic: 'mon, ma, mes',
  level: 2,
  kind: 'choice',
  question: ['Voici ___ cousins.'],
  choices: ['mes', 'mon', 'ma'],
  solutions: ['mes'],
  explain: 'cousins ist Mehrzahl.',
  hint: 'Mehrzahl',
};

test('Ibis is told the answers in the order the kid sees them', () => {
  const practice = Practice.withIbis(
    'kim',
    { mode: 'learn', subjectId: 'fr', topicIds: [], startedAt: '2026-12-10T10:00:00.000Z' },
    {},
    () => 0,
  );
  const shown = putTask(practice, choice);
  assert.deepEqual(shown.choices, ['mon', 'ma', 'mes']);
  assert.deepEqual(shown.choices, practice.current!.task.choices);
  assert.deepEqual(
    [shown.shownId, shown.onScreen, shown.solutions, shown.hint],
    ['s1', 'Voici ___ cousins.', ['mes'], 'Mehrzahl'],
  );
});

test('a task shown while the kid reads a solution is held, and Ibis is told to wait for «Weiter»', () => {
  const practice = Practice.withIbis(
    'kim',
    { mode: 'learn', subjectId: 'fr', topicIds: [], startedAt: '2026-12-10T10:00:00.000Z' },
    {},
    () => 0,
  );
  putTask(practice, choice);
  practice.reveal();
  const held = putTask(practice, { ...choice, id: 't-2' });
  assert.equal(held.held, true);
  assert.match(held.note!, /press «Weiter»/);
  assert.equal(practice.current?.shownId, 's1');
});
