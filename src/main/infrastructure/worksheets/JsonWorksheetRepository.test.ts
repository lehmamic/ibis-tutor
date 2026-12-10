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

test('only listOpen shows the sheets added in the open command, list reads the saved ones', async () => {
  const { JsonWorksheetRepository } = await import('./JsonWorksheetRepository.ts');
  const { Worksheet } = await import('../../domain/worksheets/Worksheet.ts');
  const kid = 'kim-list';
  const record = (id: string, created: string) => ({
    id,
    code: id.toUpperCase(),
    subject: 'ma',
    title: 'Blatt',
    test: false,
    tasks: [],
    created,
  });
  await writeWorksheet(kid, { ...record('ws-old', '2026-11-01'), status: 'created' });
  const sheets = new JsonWorksheetRepository();
  sheets.begin(kid);
  sheets.add(Worksheet.restore(kid, { ...record('ws-new', '2026-12-01'), status: 'created' }));
  assert.deepEqual(
    (await sheets.listOpen(kid)).map((s) => s.id),
    ['ws-new', 'ws-old'],
  );
  assert.deepEqual(
    (await sheets.list(kid)).map((s) => s.id),
    ['ws-old'],
  );
  sheets.end(kid);
  await assert.rejects(sheets.listOpen(kid));
});
