import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resultLanguages } from './resultLanguages.ts';

test('the languages of a result are the foreign ones in it, the most frequent first', () => {
  const words = [
    { questionLang: 'de-CH', answerLang: 'el-GR' },
    { questionLang: 'de-CH', answerLang: 'el-GR' },
    { answerLang: 'en-GB' },
  ];
  const tasks = [{ question: ['Was heisst ', { big: 'forest', lang: 'en-US' }] }];
  const described = [
    { tag: 'el-GR', name: 'Griechisch', letters: ['ή'] },
    { tag: 'ru-RU', name: 'Russisch', letters: ['ё'] },
  ];
  const found = resultLanguages({ words, tasks }, described);
  assert.deepEqual(
    found.map((l) => l.tag),
    ['el-GR', 'en-GB'],
    'a profile nothing in the material uses is left out',
  );
  assert.deepEqual(found[0].letters, ['ή']);
  assert.equal(found[1].name, 'Englisch', 'a language without a profile still gets its name');
});

test('a German worksheet brings no language', () => {
  assert.deepEqual(resultLanguages({ words: [], tasks: [{ question: ['Wie viel?'], answerLang: 'de-CH' }] }, []), []);
});
