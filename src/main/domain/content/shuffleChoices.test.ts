import assert from 'node:assert/strict';
import { test } from 'node:test';

import { shuffleChoices } from './shuffleChoices.ts';

const choice = (choices: string[] | undefined) => ({
  kind: 'choice' as const,
  choices,
  solutions: ['mes'],
});

test('the choices come back as a new order of the same answers', () => {
  const task = choice(['mes', 'mon', 'ma']);
  const shuffled = shuffleChoices(task, () => 0);
  assert.deepEqual(shuffled.choices, ['mon', 'ma', 'mes']);
  assert.deepEqual([...shuffled.choices!].sort(), [...task.choices!].sort());
});

test('the task itself and its solutions stay as they were', () => {
  const task = choice(['mes', 'mon', 'ma']);
  const shuffled = shuffleChoices(task, () => 0);
  assert.deepEqual(task.choices, ['mes', 'mon', 'ma']);
  assert.notEqual(shuffled, task);
  assert.deepEqual(shuffled.solutions, ['mes']);
});

test('tasks without choices to mix stay the same', () => {
  const word = { kind: 'word', solutions: ['la mère'] };
  assert.equal(
    shuffleChoices(word, () => 0),
    word,
  );
  const none = choice(undefined);
  assert.equal(
    shuffleChoices(none, () => 0),
    none,
  );
  const one = choice(['mes']);
  assert.equal(
    shuffleChoices(one, () => 0),
    one,
  );
});

test('the right answer lands on every place', () => {
  const placeOfRightAnswer = (random: number) =>
    shuffleChoices(choice(['mes', 'mon', 'ma']), () => random).choices!.indexOf('mes');
  assert.deepEqual([0.9, 0.4, 0].map(placeOfRightAnswer), [0, 1, 2]);
});
