import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isForeign, languageName, languageTag, ofLanguage, sameLanguage, scriptOf } from './languageTag.ts';

test('a tag is canonical, an invalid one is dropped and never guessed', () => {
  assert.equal(languageTag('fr-FR'), 'fr-FR');
  assert.equal(languageTag(' EN_gb '), 'en-GB');
  assert.equal(languageTag('zh-hant-tw'), 'zh-Hant-TW');
  assert.equal(languageTag('la'), 'la');
  for (const wrong of ['', 'französisch', 'deutsch', 'und', 'mul', 'f', 'fr-', 42, null, undefined, {}])
    assert.equal(languageTag(wrong), undefined, String(wrong));
});

test('foreign means another base language than the one of the app', () => {
  assert.equal(isForeign('de-DE'), false);
  assert.equal(isForeign('el-GR'), true);
  assert.equal(isForeign(undefined), false);
  assert.equal(sameLanguage('en-GB', 'en-US'), true);
  assert.equal(sameLanguage(undefined, undefined), false);
});

test('the exact region wins over the same language', () => {
  const list = [{ tag: 'en-GB' }, { tag: 'en-US' }];
  assert.equal(ofLanguage(list, 'en-US'), list[1]);
  assert.equal(ofLanguage(list, 'en-AU'), list[0]);
  assert.equal(ofLanguage(list, 'fr-FR'), undefined);
});

test('name and script come from the platform, so a new language needs no table', () => {
  assert.deepEqual([languageName('el-GR'), scriptOf('el-GR')], ['Griechisch', 'Grek']);
  assert.deepEqual([languageName('ru-RU'), scriptOf('ru-RU')], ['Russisch', 'Cyrl']);
});
