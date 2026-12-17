import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-worksheet-files-');
const { kidFolder } = await import('../persistence/storage.ts');
const { FileWorksheets } = await import('./FileWorksheets.ts');
const { worksheetView } = await import('../../application/worksheets/worksheetView.ts');
const KID = 'kim-files';

const sheet = {
  id: 'ws-1',
  code: 'A7K',
  subject: 'fr',
  title: 'Blatt',
  test: false,
  tasks: [],
  created: '2026-12-10',
  status: 'created' as const,
};
const inFolder = (name: string) => fs.existsSync(path.join(kidFolder(KID), 'worksheets', name));
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const files = (printed: string[] = []) =>
  new FileWorksheets(
    {
      print: async (html) => {
        printed.push(html);
        return Buffer.from('%PDF');
      },
    },
    { original: async (_kid, name) => (name === 'job-1-0.png' ? PNG : null) },
  );

test('the PDF and the photo are written only when the command saves', async () => {
  const store = files();
  store.begin(KID);
  await store.addPdf(KID, sheet, worksheetView(sheet, { subjectName: 'Französisch' }));
  assert.equal(store.addScan(KID, 'ws-1', 1, { name: 'Foto.JPG', bytes: new ArrayBuffer(3) }), 'ws-1-scan.jpg');
  assert.deepEqual([inFolder('ws-1.pdf'), inFolder('ws-1-scan.jpg')], [false, false]);
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual([inFolder('ws-1.pdf'), inFolder('ws-1-scan.jpg')], [true, true]);
});

test('a command that fails before its save leaves no file', async () => {
  const store = files();
  store.begin(KID);
  await store.addPdf(KID, { ...sheet, id: 'ws-2' }, worksheetView(sheet, { subjectName: 'Französisch' }));
  store.addScan(KID, 'ws-2', 2, { name: 'a.png', bytes: new ArrayBuffer(3) });
  store.end(KID);
  await store.commit(KID);
  assert.deepEqual([inFolder('ws-2.pdf'), inFolder('ws-2-scan-2.png')], [false, false]);
});

test('a file is added only inside a command', async () => {
  await assert.rejects(
    files().addPdf(KID, sheet, worksheetView(sheet, { subjectName: 'Französisch' })),
    /only inside a command/,
  );
  assert.throws(
    () => files().addScan(KID, 'ws-1', 1, { name: 'a.jpg', bytes: new ArrayBuffer(1) }),
    /only inside a command/,
  );
});

test('a task that only has its crop from the sheet prints the crop', async () => {
  const printed: string[] = [];
  const store = files(printed);
  const task = (id: string, original?: string) => ({
    id,
    subject: 'ma',
    topic: 'Zahlenstrahl',
    level: 2,
    kind: 'number' as const,
    question: ['Welche Zahl?'],
    solutions: ['40'],
    explain: '',
    hint: '',
    ...(original ? { original } : {}),
  });
  store.begin(KID);
  const withCrops = { ...sheet, id: 'ws-3', tasks: [task('t-1', 'job-1-0.png'), task('t-2', 'job-9-0.png')] };
  await store.addPdf(KID, withCrops, worksheetView(withCrops, { subjectName: 'Mathe' }));
  store.end(KID);
  assert.equal(printed[0]!.split(PNG).length - 1, 1);
  assert.match(printed[0]!, /alt="Abbildung aus dem Heft"/);
});
