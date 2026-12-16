import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, mockExam } from '../../../../../test/fakes/lessons.ts';
import { MOCK_EXAM } from '../mockExam.ts';
import { GetGlossaryPageQuery } from './GetGlossaryPage.ts';

const term = (id: string, name: string, subject = 'fr') => ({
  id,
  subject,
  term: name,
  definition: `${name} erklärt`,
  avoid: [],
  evidence: '',
  created: '2026-12-01',
  updated: '2026-12-01',
});

test('the glossary page shows the terms of one subject, sorted like a dictionary', async () => {
  const w = lessonWorld();
  w.workspace.glossary.files.set(KID, [
    term('g-1', 'Verb'),
    term('g-2', 'ändern'),
    term('g-3', 'Artikel'),
    term('g-4', 'Nenner', 'ma'),
  ]);
  const page = await w.mediator.send(GetGlossaryPageQuery, { kidId: KID, subjectId: 'fr' });
  assert.equal(page.subject, 'Französisch');
  assert.deepEqual(
    page.terms.map((t) => t.term),
    ['ändern', 'Artikel', 'Verb'],
  );
  assert.equal(page.terms[0].definition, 'ändern erklärt');
});

test('the glossary page is closed during a mock exam', async () => {
  const w = lessonWorld();
  mockExam(w);
  await assert.rejects(w.mediator.send(GetGlossaryPageQuery, { kidId: KID, subjectId: 'fr' }), {
    message: MOCK_EXAM.forKid,
  });
});
