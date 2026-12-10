import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-worksheets-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const { readWorksheet, writeWorksheet } = await import('./JsonWorksheetRepository.ts');
const KID = 'kim-sheets';

test('worksheets are only read with a safe id', async () => {
  await assert.rejects(readWorksheet(KID, '../x'));
  assert.equal(await readWorksheet(KID, 'ws-nothing'), null);
  const sheet = {
    id: 'ws-1',
    code: 'A7K',
    subject: 'ma',
    title: 'Blatt',
    test: false,
    tasks: [],
    created: '2026-11-30',
    status: 'created' as const,
  };
  await writeWorksheet(KID, sheet);
  assert.equal((await readWorksheet(KID, 'ws-1'))?.code, 'A7K');
});
