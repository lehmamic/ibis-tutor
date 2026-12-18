import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject, subjectMediator } from '../../../../../test/fakes/subjects.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { ChooseVoiceCommand, ChooseVoiceCommandHandler } from './ChooseVoice.ts';

const KID = 'kim';
const GREEK = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] };

const world = () =>
  subjectMediator(
    [subject('gr', 'Altes Dorf', { languages: [GREEK] })],
    ChooseVoiceCommand,
    (deps) => new ChooseVoiceCommandHandler(deps),
  );

test('the parents choose the voice of a language and can go back to the one the app picks', async () => {
  const w = world();
  await w.send({ kidId: KID, subjectId: 'gr', tag: 'el-GR', voice: 'Melina' });
  assert.equal(w.subjects.subjects[0].languages?.[0].voice, 'Melina');
  await w.send({ kidId: KID, subjectId: 'gr', tag: 'el-GR' });
  assert.equal(w.subjects.subjects[0].languages?.[0].voice, undefined);
});

test('only the parents choose, and only for a language of the subject', async () => {
  const w = world();
  await assert.rejects(
    w.send({ kidId: KID, subjectId: 'gr', tag: 'fr-FR', voice: 'Thomas' }),
    /gehört nicht zu diesem Fach/,
  );
  w.actor.parentsOpen = false;
  await assert.rejects(w.send({ kidId: KID, subjectId: 'gr', tag: 'el-GR' }), { message: PARENTS_NEEDED });
});
