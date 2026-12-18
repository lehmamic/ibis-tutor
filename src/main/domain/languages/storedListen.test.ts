import assert from 'node:assert/strict';
import { test } from 'node:test';

import { storedListen } from './storedListen.ts';

test('a stored listening text is read with its known fields; a broken one is none', () => {
  const listen = {
    lang: 'fr-FR',
    lines: [{ speaker: 'Lou', text: 'Bonjour' }],
    textId: 'l1',
    title: 'Au bois',
    questions: 2,
  };
  assert.deepEqual(storedListen({ ...listen, future: 1 }), listen);
  assert.deepEqual(storedListen({ lang: 'fr_fr', lines: [null, { text: 'Bonjour' }] }), {
    lang: 'fr-FR',
    lines: [{ text: 'Bonjour' }],
  });
  for (const broken of [undefined, 'x', {}, { lang: '??', lines: [{ text: 'a' }] }, { lang: 'fr', lines: [] }])
    assert.equal(storedListen(broken), undefined);
});
