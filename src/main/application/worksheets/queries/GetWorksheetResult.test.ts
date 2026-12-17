import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkedWithMissing, worksheetMediator } from '../../../../../test/fakes/worksheets.ts';
import { CreateWorksheetCommand } from '../commands/CreateWorksheet.ts';
import { GetWorksheetResultQuery } from './GetWorksheetResult.ts';

const KID = 'kim';

test('the result shows each task with what was read, and hides the solution of a task still open', async () => {
  const world = worksheetMediator();
  const { mediator } = world;
  const { sheet, count, missing } = await checkedWithMissing(world);
  const result = await mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id });
  assert.deepEqual([result.right, result.total, result.missing], [count.right, count.total, missing]);
  assert.deepEqual(result.items[0], {
    n: 1,
    question: 'Wort 1',
    read: 'falsch',
    state: 'wrong',
    solution: sheet.tasks[0].solutions[0],
    tag: result.items[0].tag,
  });
  assert.equal(result.items[1].state, 'right');
  const open = result.items.find((i) => i.n === missing[0])!;
  assert.deepEqual([open.state, open.solution], ['missing', undefined]);
  assert.deepEqual(result.practise, ['Familie']);
  assert.deepEqual(result.sure, []);
  assert.deepEqual(result.photos, [{ page: 1, picture: 'data:image/png;base64,AAAA' }]);
  assert.equal(result.canAddPhotos, true);
});

test('a sheet that is not checked has no result', async () => {
  const { mediator } = worksheetMediator();
  const sheet = await mediator.send(CreateWorksheetCommand, { kidId: KID, subjectId: 'fr' });
  await assert.rejects(mediator.send(GetWorksheetResultQuery, { kidId: KID, sheetId: sheet.id }), /noch nicht geprüft/);
});
