import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TutorTaskView } from '../../../shared/views/ibis.ts';
import type { PracticePart } from '../../application/abstractions/IIbisSessions.ts';
import { PracticeEpisode } from './PracticeEpisode.ts';

const task = (shownId: string, over: Partial<TutorTaskView> = {}): TutorTaskView => ({
  shownId,
  topic: 'Familie',
  level: 2,
  kind: 'word',
  question: ['Frage'],
  attempts: 3,
  state: 'shown',
  ...over,
});

const part = (t?: TutorTaskView): PracticePart => ({ task: t, results: [], stars: 0 });

const episode = () =>
  new PracticeEpisode(
    'kim',
    { startedAt: '2026-12-10T10:00:00.000Z', view: part() },
    {
      onView: () => {},
      onFinished: () => {},
    },
  );

test('messages while the kid reads a solution stay next to that task and not in the bubble', () => {
  const e = episode();
  e.show(part(task('s1', { waiting: true })));
  e.say('Bei Mehrzahl heisst es mes.');
  e.say('Schau dir die Lösung in Ruhe an.');
  assert.deepEqual(e.view().task?.notes, ['Bei Mehrzahl heisst es mes.', 'Schau dir die Lösung in Ruhe an.']);
  assert.equal(e.view().coach, undefined);

  e.show(part(task('s1')));
  e.say('Weiter gehts.');
  assert.equal(e.view().task?.notes?.length, 2);

  e.show(part(task('s2', { state: 'ask', attempts: 0 })));
  assert.equal(e.view().task?.notes, undefined);
});

test('messages during an open task or after a right answer are not kept next to the task', () => {
  const e = episode();
  e.show(part(task('s1', { state: 'ask', attempts: 0 })));
  e.say('Los gehts!');
  e.show(part(task('s1', { state: 'right' })));
  e.say('Super!');
  assert.equal(e.view().task?.notes, undefined);
});

test('after «Weiter» the explanation of the old task does not come back in the bubble', () => {
  const e = episode();
  e.show(part(task('s1', { waiting: true })));
  e.say('Bei Mehrzahl heisst es mes.');
  e.show(part(task('s2', { state: 'ask', attempts: 0 })));
  assert.equal(e.view().coach, undefined);
  assert.equal(e.view().task?.notes, undefined);

  e.say('Neue Aufgabe!');
  assert.deepEqual(e.view().coach, { id: 2, text: 'Neue Aufgabe!' });
});

test('a message during an open task goes to the bubble', () => {
  const e = episode();
  e.show(part(task('s1', { state: 'ask', attempts: 0 })));
  e.say('Los gehts!');
  assert.deepEqual(e.view().coach, { id: 1, text: 'Los gehts!' });
});
