import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, mockExam, readySheet } from '../../../../../test/fakes/lessons.ts';
import { MOCK_EXAM } from '../mockExam.ts';
import { PrintReferenceCommand } from './PrintReference.ts';

test('the current sheet is printed and the PDF opened', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet({}, 2)]);
  assert.equal(await w.mediator.send(PrintReferenceCommand, { kidId: KID, topicId: 'tp-a' }), true);
  assert.deepEqual(
    w.printer.printed.map((p) => ('version' in p ? p.version : 0)),
    [2],
  );
  assert.deepEqual(w.opened, ['/prints/spickzettel-tp-a.pdf']);
});

test('no print without a sheet or during a mock exam', async () => {
  const w = lessonWorld();
  await assert.rejects(w.mediator.send(PrintReferenceCommand, { kidId: KID, topicId: 'tp-a' }), /keinen Spickzettel/);
  w.references.files.set(KID, [readySheet()]);
  mockExam(w);
  await assert.rejects(w.mediator.send(PrintReferenceCommand, { kidId: KID, topicId: 'tp-a' }), {
    message: MOCK_EXAM.forKid,
  });
  assert.deepEqual(w.opened, []);
});
