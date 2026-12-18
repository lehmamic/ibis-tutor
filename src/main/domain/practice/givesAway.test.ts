import assert from 'node:assert/strict';
import { test } from 'node:test';

import { givesAway } from './givesAway.ts';

test('a text gives the solution away by its words, whatever the case, accents or punctuation', () => {
  const task = { solutions: ['la forêt', 'le bois'] };
  assert.equal(givesAway('Écoute: LA FORET!', task), true);
  assert.equal(givesAway('C’est le bois.', task), true);
  assert.equal(givesAway('le boisé', task), false);
  assert.equal(givesAway('Très bien', task), false);
  assert.equal(givesAway('Το δάσος', { solutions: ['το δάσος'] }), true);
});

test('the lines of a listening text are secret too, and an empty solution blocks nothing', () => {
  const listen = { lang: 'fr-FR', lines: [{ text: 'Il pleut.' }] };
  assert.equal(givesAway('il pleut', { solutions: ['Regen'], listen }), true);
  assert.equal(givesAway('Bravo', { solutions: ['?'] }), false);
});
