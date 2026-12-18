import assert from 'node:assert/strict';
import { test } from 'node:test';

import { languageFacts, languageTitle } from './languageTexts.ts';

test('a profile reads as plain facts, and what it does not say is left out', () => {
  assert.deepEqual(
    languageFacts({
      tag: 'ru-RU',
      name: 'Russisch',
      script: 'Cyrl',
      form: ['letters', 'spacing'],
      equalLetters: [['ё', 'е']],
      pronunciation: 'ж klingt weich.',
    }),
    [
      { label: 'Schrift', text: 'Kyrillisch' },
      { label: 'Zählt nur als Formfehler', text: 'gleichwertige Buchstaben, Abstände' },
      { label: 'Gilt als gleich', text: 'ё = е' },
      { label: 'Aussprache', text: 'ж klingt weich.' },
    ],
  );
  assert.deepEqual(languageFacts({ tag: 'it-IT', name: '' }), []);
  assert.equal(languageTitle({ tag: 'it-IT', name: '' }), 'Italienisch');
});
