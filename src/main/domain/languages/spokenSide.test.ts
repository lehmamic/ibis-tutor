import assert from 'node:assert/strict';
import { test } from 'node:test';

import { spokenSide } from './spokenSide.ts';

const FRENCH = [{ tag: 'fr-FR' }];

test('the answer is spoken when it is in a language of the subject, only its first alternative', () => {
  const word = {
    question: 'der Wald|das Gehölz',
    answer: 'la forêt|le bois',
    questionLang: 'de-CH',
    answerLang: 'fr-FR',
  };
  assert.deepEqual(spokenSide(word, FRENCH), {
    lang: 'fr-FR',
    text: 'la forêt',
    meanings: ['der Wald', 'das Gehölz'],
    meaningLang: 'de-CH',
  });
});

test('a card the other way round speaks its question', () => {
  const word = { question: 'la forêt', answer: 'der Wald', questionLang: 'fr-CH', answerLang: 'de-CH' };
  assert.equal(spokenSide(word, FRENCH)?.text, 'la forêt');
  assert.equal(spokenSide(word, FRENCH)?.lang, 'fr-CH');
});

test('nothing is spoken without a tag, in a language the subject does not have, or without a meaning', () => {
  assert.equal(spokenSide({ question: 'der Wald', answer: 'la forêt' }, FRENCH), null);
  assert.equal(spokenSide({ question: 'der Wald', answer: 'forest', answerLang: 'en-GB' }, FRENCH), null);
  assert.equal(spokenSide({ question: 'der Wald', answer: 'la forêt', answerLang: 'fr-FR' }, undefined), null);
  assert.equal(spokenSide({ question: ' | ', answer: 'la forêt', answerLang: 'fr-FR' }, FRENCH), null);
});
