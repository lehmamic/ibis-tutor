import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, mockExam } from '../../../../../test/fakes/lessons.ts';
import { MOCK_EXAM } from '../mockExam.ts';
import { PrintGlossaryCommand } from './PrintGlossary.ts';

const term = (id: string, name: string) => ({
  id,
  subject: 'fr',
  term: name,
  definition: `${name} erklärt`,
  avoid: [],
  evidence: '',
  created: '2026-12-01',
  updated: '2026-12-01',
});

test('the glossary of a subject is printed sorted and the PDF opened', async () => {
  const w = lessonWorld();
  w.workspace.glossary.files.set(KID, [term('g-1', 'Verb'), term('g-2', 'Artikel')]);
  assert.equal(await w.mediator.send(PrintGlossaryCommand, { kidId: KID, subjectId: 'fr' }), true);
  const [printed] = w.printer.printed;
  assert.ok(printed && 'terms' in printed);
  assert.deepEqual(
    printed.terms.map((t) => t.term),
    ['Artikel', 'Verb'],
  );
  assert.deepEqual(w.opened, ['/prints/glossar-fr.pdf']);
});

test('no glossary print during a mock exam or for an unknown subject', async () => {
  const w = lessonWorld();
  await assert.rejects(w.mediator.send(PrintGlossaryCommand, { kidId: KID, subjectId: 'xx' }), /Fach/);
  mockExam(w);
  await assert.rejects(w.mediator.send(PrintGlossaryCommand, { kidId: KID, subjectId: 'fr' }), {
    message: MOCK_EXAM.forKid,
  });
  assert.deepEqual(w.opened, []);
});
