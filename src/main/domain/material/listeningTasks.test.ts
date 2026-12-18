import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LISTENING, listeningTasks } from './listeningTasks.ts';

const question = (over = {}) => ({
  kind: 'choice',
  question: ['Wo ist Lou?'],
  choices: ['im Wald', 'am See'],
  solutions: ['im Wald'],
  explain: 'Lou sagt es am Anfang.',
  hint: '',
  level: 1,
  ...over,
});

const text = (over = {}) => ({
  title: 'Au bois',
  lang: 'fr-FR',
  lines: [{ speaker: 'Lou', text: 'Je suis dans la forêt.' }],
  questions: [question(), question({ kind: 'word', question: ['Wer spricht?'], solutions: ['Lou'] })],
  ...over,
});

const tasks = (...raw: unknown[]) => listeningTasks(raw, 1, () => 'page.jpg');

test('each question of a listening text becomes a task that carries the whole text', () => {
  const made = tasks(text());
  assert.deepEqual(
    made.map((t) => [t.kind, t.solutions, t.file, t.listen?.textId, t.listen?.questions]),
    [
      ['choice', ['im Wald'], 'page.jpg', 'l1', 2],
      ['word', ['Lou'], 'page.jpg', 'l1', 2],
    ],
  );
  assert.deepEqual(made[0].listen?.lines, [{ speaker: 'Lou', text: 'Je suis dans la forêt.' }]);
  assert.equal(made[0].topic, 'Hörverstehen');
});

test('a text without a language, without lines, without a usable question or too long is left out', () => {
  assert.deepEqual(tasks(text({ lang: 'Französisch' })), []);
  assert.deepEqual(tasks(text({ lines: [] })), []);
  assert.deepEqual(tasks(text({ questions: [question({ kind: 'number', solutions: ['3'] })] })), []);
  assert.deepEqual(tasks(text({ lines: [{ text: 'a'.repeat(400) }, { text: 'b'.repeat(400) }] })), []);
  assert.deepEqual(tasks('broken', null), []);
});

test('at most five questions per text', () => {
  assert.equal(tasks(text({ questions: Array.from({ length: 8 }, () => question()) })).length, LISTENING.questions);
});
