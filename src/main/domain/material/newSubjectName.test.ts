import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newSubjectName } from './newSubjectName.ts';

test('a new subject is named after the suggestion, else the first topic, else «Allgemein»', () => {
  assert.equal(newSubjectName({ suggestedSubject: ' Mathe ', topics: ['Brüche'] }), 'Mathe');
  assert.equal(newSubjectName({ suggestedSubject: '  ', topics: [' Brüche'] }), 'Brüche');
  assert.equal(newSubjectName({}), 'Allgemein');
});
