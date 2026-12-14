import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkWord } from '../practice/checkAnswer.ts';
import { wordTask } from './pick.ts';

test('a flashcard task accepts every right answer', () => {
  const task = wordTask({ id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère|la maman' });
  assert.equal(checkWord('la maman', task.solutions).ok, true);
  assert.equal(checkWord('la mere', task.solutions).tag, 'Akzent');
});
