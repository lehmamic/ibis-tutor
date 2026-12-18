import assert from 'node:assert/strict';
import { test } from 'node:test';

import { languageRules } from './languageRules.ts';

test('the rules of an answer come from the profile of its language, else there are none', () => {
  const languages = [{ tag: 'fr-FR', name: 'Französisch', letters: ['é'], pronunciation: 'nasal', voice: 'Thomas' }];
  assert.deepEqual(languageRules(languages, 'fr-CH'), { tag: 'fr-FR', letters: ['é'] });
  assert.equal(languageRules(languages, 'en-GB'), undefined);
  assert.equal(languageRules(languages, undefined), undefined);
  assert.equal(languageRules(undefined, 'fr-FR'), undefined);
});
