import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isForeign, ownName, profileOf, rankVoices, spokenText, type Voice } from './voices.ts';

const voice = (name: string, lang: string, over: Partial<Voice> = {}): Voice => ({
  name,
  lang,
  localService: true,
  voiceURI: 'uri:' + name,
  ...over,
});
const VOICES = [
  voice('Eddy (French (France))', 'fr-FR'),
  voice('Amélie', 'fr-CA'),
  voice('Thomas', 'fr-FR'),
  voice('Online', 'fr-FR', { localService: false }),
  voice('Daniel', 'en-GB'),
];
const names = (tag: string, chosen?: string, list = VOICES) => rankVoices(list, tag, chosen).map((v) => v.name);

test('the region comes first, then the same language, joke voices last, never a voice from the internet', () => {
  assert.deepEqual(names('fr-FR'), ['Thomas', 'Amélie', 'Eddy (French (France))']);
  assert.deepEqual(names('fr_CH'), ['Amélie', 'Thomas', 'Eddy (French (France))']);
});

test('a better version of a voice wins within its region', () => {
  const better = voice('Audrey (Enhanced)', 'fr-FR');
  assert.equal(names('fr-FR', undefined, [...VOICES, better])[0], 'Audrey (Enhanced)');
  assert.equal(names('fr-CA', undefined, [...VOICES, better])[0], 'Amélie');
});

test('the choice of the parents wins, a choice that is gone falls back', () => {
  assert.equal(names('fr-FR', 'uri:Eddy (French (France))')[0], 'Eddy (French (France))');
  assert.equal(names('fr-FR', 'uri:Gone')[0], 'Thomas');
});

test('without a voice of the language there is none, never another language', () => {
  assert.deepEqual(names('el-GR'), []);
});

test('only another language than German is foreign', () => {
  assert.deepEqual(
    ['de-CH', 'de-DE', undefined, 'fr-FR', 'el'].map((t) => isForeign(t)),
    [false, false, false, true, true],
  );
});

test('the profile of the exact tag wins over one of the same language', () => {
  const list = [
    { tag: 'en-US', name: 'a' },
    { tag: 'en-GB', name: 'b' },
  ];
  assert.equal(profileOf(list, 'en-GB')?.name, 'b');
  assert.equal(profileOf(list, 'en-AU')?.name, 'a');
  assert.equal(profileOf(list, 'it-IT'), undefined);
  assert.equal(profileOf(list, undefined), undefined);
});

test('a gap is a pause, and a language can say its own name', () => {
  assert.equal(spokenText('Voici ___ cousins.'), 'Voici  …  cousins.');
  assert.equal(ownName('it-IT'), 'italiano');
});
