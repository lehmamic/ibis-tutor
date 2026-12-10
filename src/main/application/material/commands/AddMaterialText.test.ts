import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { AddMaterialTextCommand } from './AddMaterialText.ts';

const KID = 'kim';

test('a text needs at least 10 characters and starts a job', async () => {
  const { mw, mediator, started } = materialMediator();
  await assert.rejects(mediator.send(AddMaterialTextCommand, { kidId: KID, text: '  kurz   ' }), /10/);
  await mediator.send(AddMaterialTextCommand, { kidId: KID, text: '  Dezimalzahlen: Zehntel ' });
  assert.equal(mw.materials.files[0].text, 'Dezimalzahlen: Zehntel');
  assert.equal(started.length, 1);
});

test('a missing text is refused before anything is saved', async () => {
  const { mw, mediator, started } = materialMediator();
  await assert.rejects(
    mediator.send(AddMaterialTextCommand, { kidId: KID } as { kidId: string; text: string }),
    /Invalid input for AddMaterialText: text/,
  );
  assert.deepEqual([mw.materials.files, started], [[], []]);
});

test('a text longer than 4000 characters is saved shortened', async () => {
  const { mw, mediator } = materialMediator();
  await mediator.send(AddMaterialTextCommand, { kidId: KID, text: 'a'.repeat(5000) });
  assert.equal(mw.materials.files[0].text?.length, 4000);
});
