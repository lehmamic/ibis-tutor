// pick.test.ts – Which tasks a practice picks, and the task a flashcard becomes.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Task } from '../../../shared/views/content.ts';
import { checkWord } from '../../domain/practice/checkAnswer.ts';
import { pickTasks, wordTask } from './pick.ts';

test('a flashcard task accepts every right answer', () => {
  const task = wordTask({ id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère|la maman' });
  assert.equal(checkWord('la maman', task.solutions).ok, true);
  assert.equal(checkWord('la mere', task.solutions).tag, 'Akzent');
});

test('pickTasks prefers the current level', () => {
  const tasks: Task[] = [1, 2, 3, 4, 5].flatMap((level) =>
    Array.from({ length: 20 }, (_, i) => ({
      id: level + '-' + i,
      subject: 'ma',
      topic: 'x',
      level,
      kind: 'number' as const,
      question: [],
      solutions: ['1'],
      explain: '',
      hint: '',
    })),
  );
  const picked = pickTasks(tasks, 3, 40);
  const atLevel = picked.filter((t) => t.level === 3).length;
  assert.equal(picked.length, 40);
  assert.ok(atLevel > picked.filter((t) => t.level === 1).length);
});
