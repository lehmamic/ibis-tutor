// palette.test.ts – The palette of the app gives a colour to every new subject.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { subject } from '../../../../test/fakes/subjects.ts';
import { SubjectList } from '../../domain/subjects/SubjectList.ts';
import { SUBJECT_PALETTE } from './palette.ts';

const KID = 'kim';

const list = (...subjects: ReturnType<typeof subject>[]) => SubjectList.restore(KID, subjects);

test('the palette of the app gives a colour to every new subject', () => {
  const l = list();
  for (let i = 0; i < SUBJECT_PALETTE.length + 1; i++)
    assert.match(l.findOrMake({ name: 'Fach ' + i }, false, SUBJECT_PALETTE).color, /^#[0-9a-f]{6}$/i);
});
