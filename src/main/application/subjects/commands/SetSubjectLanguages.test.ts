import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject, subjectMediator } from '../../../../../test/fakes/subjects.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetSubjectLanguagesCommand, SetSubjectLanguagesCommandHandler } from './SetSubjectLanguages.ts';

const KID = 'kim';
const GREEK = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] };

const world = () =>
  subjectMediator(
    [subject('gr', 'Altes Dorf', { languages: [GREEK] })],
    SetSubjectLanguagesCommand,
    (deps) => new SetSubjectLanguagesCommandHandler(deps),
  );

test('the parents set the languages, the first is the main one, a kept one keeps its rules', async () => {
  const w = world();
  const changed = await w.send({ kidId: KID, subjectId: 'gr', tags: ['it_it', 'el-GR'] });
  assert.deepEqual(
    changed.languages?.map((l) => [l.tag, l.letters]),
    [
      ['it-IT', undefined],
      ['el-GR', ['ά']],
    ],
  );
  assert.deepEqual(w.subjects.subjects[0].languages, changed.languages);
});

test('an unknown language is refused, and only the parents change it', async () => {
  const w = world();
  await assert.rejects(w.send({ kidId: KID, subjectId: 'gr', tags: ['Elbisch'] }), /Diese Sprache kennt die App nicht/);
  w.actor.parentsOpen = false;
  await assert.rejects(w.send({ kidId: KID, subjectId: 'gr', tags: [] }), { message: PARENTS_NEEDED });
  assert.deepEqual(w.subjects.subjects[0].languages, [GREEK]);
});
