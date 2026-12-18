import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  bareProfile,
  cleanLanguageProfile,
  cleanLanguageProfiles,
  isBareProfile,
  missingLanguages,
  storedLanguageProfiles,
} from './cleanLanguageProfile.ts';

test('a profile keeps what fits and drops the rest', () => {
  const profile = cleanLanguageProfile({
    tag: 'ru-ru',
    name: ' Russisch ',
    script: 'cyrillic',
    letters: ['ё', 'й', 'ё', 'zwei', 7],
    keyboard: ['й ц у', ''],
    form: ['letters', 'nonsense'],
    equalLetters: [['ё', 'е'], ['x']],
    articles: 'none',
    pronunciation: ' weich ',
    voice: 'Anyone',
  });
  assert.deepEqual(profile, {
    tag: 'ru-RU',
    name: 'Russisch',
    script: 'Cyrl',
    letters: ['ё', 'й'],
    keyboard: ['йцу'],
    form: ['letters'],
    equalLetters: [['ё', 'е']],
    pronunciation: 'weich',
  });
});

test('no tag, no profile; a language comes once and never more than six', () => {
  assert.equal(cleanLanguageProfile({ name: 'Russisch' }), null);
  assert.equal(cleanLanguageProfile('ru'), null);
  assert.deepEqual(
    cleanLanguageProfiles([{ tag: 'en-GB' }, { tag: 'en-US' }, null]).map((p) => p.tag),
    ['en-GB'],
  );
  const many = ['fr', 'en', 'it', 'es', 'ru', 'el', 'pt'].map((tag) => ({ tag }));
  assert.equal(cleanLanguageProfiles(many).length, 6);
  assert.deepEqual(cleanLanguageProfiles(undefined), []);
});

test("the voice comes only from the parents' file, never from a job", () => {
  assert.equal(cleanLanguageProfiles([{ tag: 'fr-FR', voice: 'Thomas' }])[0].voice, undefined);
  assert.equal(storedLanguageProfiles([null, { tag: 'fr-FR', voice: 'Thomas' }])[0].voice, 'Thomas');
  assert.deepEqual(storedLanguageProfiles('broken'), []);
});

test('a language is missing when it is new or only its name is known', () => {
  const full = { ...bareProfile('el-GR'), letters: ['ή'] };
  assert.equal(isBareProfile(bareProfile('el-GR')), true);
  assert.deepEqual(missingLanguages([full], undefined), [full]);
  assert.deepEqual(missingLanguages([full], [bareProfile('el-GR')]), [full]);
  assert.deepEqual(missingLanguages([full], [{ ...bareProfile('el-GR'), letters: ['ό'] }]), []);
  assert.deepEqual(missingLanguages([bareProfile('el-GR')], [bareProfile('el-GR')]), []);
});
