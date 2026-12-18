import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkWord } from '../practice/checkAnswer.ts';
import { heardWordTask, wordTask } from './pick.ts';

test('a flashcard task accepts every right answer', () => {
  const task = wordTask({ id: 'w1', subject: 'fr', question: 'die Mutter', answer: 'la mère|la maman' });
  assert.equal(checkWord('la maman', task.solutions).ok, true);
  assert.equal(checkWord('la mere', task.solutions).tag, 'Akzent');
});

const FRENCH = [{ tag: 'fr-FR', name: 'Französisch', letters: ['ê'], equalLetters: [['e', 'é']] }];
const french = (id: string, question: string, answer: string) => ({
  id,
  subject: 'fr',
  question,
  answer,
  questionLang: 'de-CH',
  answerLang: 'fr-FR',
});
const FOREST = french('w1', 'der Wald', 'la forêt|le bois');
const OTHERS = [
  FOREST,
  french('w2', 'der See', 'le lac'),
  french('w3', 'der Wald|das Holz', 'le bois'),
  french('w4', 'der Berg', 'la montagne'),
  french('w5', 'der Fluss', 'la rivière'),
  french('w6', 'die Wiese', 'le pré'),
];

test('a flashcard carries its languages and the rules of the answer', () => {
  const task = wordTask(FOREST, FRENCH);
  assert.deepEqual(task.question[1], { big: 'der Wald', lang: 'de-CH' });
  assert.equal(task.answerLang, 'fr-FR');
  assert.deepEqual(task.rules?.equalLetters, [['e', 'é']]);
  assert.equal(task.listen, undefined);
});

test('a dictation asks for exactly the text the child hears, and the question does not show it', () => {
  const task = heardWordTask(FOREST, 'hear-write', FRENCH)!;
  assert.equal(task.id, 'word-w1~hear-write');
  assert.deepEqual([task.wordId, task.direction], ['w1', 'hear-write']);
  assert.deepEqual(task.listen, { lang: 'fr-FR', lines: [{ text: 'la forêt' }] });
  assert.deepEqual(task.solutions, ['la forêt']);
  assert.doesNotMatch(JSON.stringify(task.question), /for|Wald/);
});

test('the meaning is a choice with three other meanings in a fixed order, never a synonym', () => {
  const task = heardWordTask(FOREST, 'hear-meaning', FRENCH, OTHERS)!;
  assert.equal(task.kind, 'choice');
  assert.deepEqual(task.choices, ['der Wald', 'der See', 'der Berg', 'der Fluss']);
  assert.deepEqual(task.solutions, ['der Wald']);
  assert.deepEqual(heardWordTask(FOREST, 'hear-meaning', FRENCH, OTHERS), task);
});

test('with too few other meanings the child types the meaning', () => {
  const task = heardWordTask(FOREST, 'hear-meaning', FRENCH, OTHERS.slice(0, 3))!;
  assert.deepEqual([task.kind, task.solutions, task.choices], ['word', ['der Wald'], undefined]);
  assert.equal(task.answerLang, 'de-CH');
});

test('a word without a spoken side has no listening task', () => {
  assert.equal(heardWordTask({ ...FOREST, answerLang: undefined }, 'hear-write', FRENCH), null);
});
