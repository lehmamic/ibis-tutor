import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject } from '../../../../test/fakes/subjects.ts';
import { eventText } from '../../application/conversation/eventText.ts';
import { KidError } from '../KidError.ts';
import { LANGUAGE_NOT_HERE, SUBJECT_GONE, SubjectList } from './SubjectList.ts';

const KID = 'kim';

const list = (...subjects: ReturnType<typeof subject>[]) => SubjectList.restore(KID, subjects);

const PALETTE = ['#111111', '#222222', '#333333'];

test('adding a subject raises SubjectAdded; a name that is there already is an error the kid sees', () => {
  const l = list(subject('fr', 'Französisch'));
  const made = l.add({ name: 'Mathe', book: 'Mathbuch', color: '#abcdef' }, PALETTE);
  assert.deepEqual(made, {
    id: 'mathe',
    name: 'Mathe',
    color: '#abcdef',
    book: 'Mathbuch',
    material: 0,
  });
  const events = l.takeEvents();
  assert.deepEqual(events, [{ type: 'SubjectAdded', subjectId: 'mathe', name: 'Mathe' }]);
  assert.ok(eventText(events[0]));
  assert.throws(
    () => l.add({ name: 'französisch' }, PALETTE),
    (e: unknown) => e instanceof KidError && /«französisch» gibt es schon/.test(e.message),
  );
  assert.deepEqual(l.takeEvents(), []);
});

test('find or make: the subject of that name, else a new one with an id from the name and the next colour', () => {
  const l = list(subject('fr', 'Französisch'));
  assert.equal(l.findOrMake({ name: ' französisch ' }, true, PALETTE).id, 'fr');
  const nmg = l.findOrMake({ name: 'Natur, Mensch, Gesellschaft und noch mehr' }, true, PALETTE);
  assert.equal(nmg.id, 'natur-mensch-ges');
  assert.equal(nmg.color, '#222222');
  assert.equal(nmg.fromMaterial, true);
  const again = l.findOrMake({ name: 'Natur, Mensch, Geschichte' }, false, PALETTE);
  assert.equal(again.id, 'natur-mensch-ges-2');
  assert.ok(again.id.length <= 20);
  assert.equal(again.fromMaterial, undefined);
  assert.equal(again.color, '#333333');
  assert.throws(() => l.findOrMake({ name: '  ' }, true, PALETTE), KidError);
  assert.deepEqual(l.takeEvents(), [], 'material tells about itself');
});

test('approved material counts in its subject', () => {
  const l = list(subject('fr', 'Französisch'));
  l.materialArrived('fr');
  assert.deepEqual(l.byId('fr'), subject('fr', 'Französisch', { material: 1 }));
  l.materialArrived('nope');
  assert.equal(l.list().length, 1);
});

test('material that leaves takes its count along to the new subject', () => {
  const l = list(subject('fr', 'Französisch', { material: 2 }), subject('ma', 'Mathe'));
  assert.equal(l.materialLeft('fr', 'ma'), undefined);
  assert.deepEqual(l.byId('fr'), subject('fr', 'Französisch', { material: 1 }));
  assert.deepEqual(l.byId('ma'), subject('ma', 'Mathe', { material: 1 }));
});

test('a subject made for material may go away once its last material left; one the kid made never', () => {
  const l = list(
    subject('nmg', 'NMG', { material: 1, fromMaterial: true }),
    subject('fr', 'Französisch', { material: 1 }),
    subject('ma', 'Mathe'),
  );
  assert.equal(l.materialLeft('nmg', 'ma')?.id, 'nmg');
  assert.equal(l.materialLeft('fr', 'ma'), undefined);
  l.remove('nmg');
  assert.deepEqual(
    l.list().map((s) => s.id),
    ['fr', 'ma'],
  );
});

const GREEK = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'], form: ['accent' as const] };

test('an approved language is added once; what the parents approved or chose is never overwritten', () => {
  const l = list(subject('gr', 'Altes Dorf'));
  l.learnLanguages('gr', [GREEK]);
  l.chooseVoice('gr', 'el-GR', 'Melina');
  l.learnLanguages('gr', [
    { ...GREEK, letters: ['ώ'], pronunciation: 'weich' },
    { tag: 'en-GB', name: 'Englisch' },
  ]);
  assert.deepEqual(l.byId('gr')?.languages, [
    { ...GREEK, voice: 'Melina', pronunciation: 'weich' },
    { tag: 'en-GB', name: 'Englisch' },
  ]);
  l.learnLanguages('gone', [GREEK]);
});

test('the parents order, add and remove languages; a kept one keeps its rules', () => {
  const l = list(subject('gr', 'Altes Dorf', { languages: [GREEK], listening: true }));
  const changed = l.changeLanguages('gr', ['it-IT', 'el-GR', 'it-CH']);
  assert.deepEqual(
    changed.languages?.map((x) => [x.tag, x.name, x.letters]),
    [
      ['it-IT', 'Italienisch', undefined],
      ['el-GR', 'Griechisch', ['ά']],
    ],
  );
  assert.equal(changed.listening, true);
  assert.equal(l.changeLanguages('gr', []).listening, undefined, 'without a language there is nothing to hear');
  assert.throws(() => l.changeLanguages('gone', []), { message: SUBJECT_GONE });
});

test('listening goes off with the last foreign language, because its switch is gone too', () => {
  const languages = [
    { tag: 'de-CH', name: 'Deutsch' },
    { tag: 'fr-FR', name: 'Französisch' },
  ];
  const l = list(subject('fr', 'Französisch', { languages, listening: true }));
  assert.equal(l.changeLanguages('fr', ['fr-FR', 'de-CH']).listening, true);
  assert.equal(l.changeLanguages('fr', ['de-CH']).listening, undefined);
});

test('a voice belongs to a language of the subject and can be given back', () => {
  const l = list(subject('gr', 'Altes Dorf', { languages: [GREEK] }));
  assert.equal(l.chooseVoice('gr', 'el-GR', 'Melina').languages?.[0].voice, 'Melina');
  assert.equal(l.chooseVoice('gr', 'el-GR', undefined).languages?.[0].voice, undefined);
  assert.throws(() => l.chooseVoice('gr', 'fr-FR', 'Thomas'), { message: LANGUAGE_NOT_HERE });
});

test('listening is switched on and off', () => {
  const l = list(subject('gr', 'Altes Dorf', { languages: [GREEK] }));
  assert.equal(l.setListening('gr', true).listening, true);
  assert.equal(l.setListening('gr', false).listening, undefined);
});
