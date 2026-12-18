import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject, subjectMediator } from '../../../../../test/fakes/subjects.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { SetListeningCommand, SetListeningCommandHandler } from './SetListening.ts';

const KID = 'kim';
const GREEK = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] };

const world = () =>
  subjectMediator(
    [subject('gr', 'Altes Dorf', { languages: [GREEK] })],
    SetListeningCommand,
    (deps) => new SetListeningCommandHandler(deps),
  );

test('the parents turn listening on and off for a subject', async () => {
  const w = world();
  await w.send({ kidId: KID, subjectId: 'gr', on: true });
  assert.equal(w.subjects.subjects[0].listening, true);
  await w.send({ kidId: KID, subjectId: 'gr', on: false });
  assert.equal(w.subjects.subjects[0].listening, undefined);
});

test('the child and Ibis cannot turn it on', async () => {
  const w = world();
  w.actor.parentsOpen = false;
  await assert.rejects(w.send({ kidId: KID, subjectId: 'gr', on: true }), { message: PARENTS_NEEDED });
  assert.equal(w.subjects.subjects[0].listening, undefined);
});
