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
    { scale: async (file, maxSide) => `scaled:${path.basename(file)}:${maxSide}` },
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

test('a sheet gets its sheet PDF and its own solution PDF, and the solutions only in the second', async () => {
  const printed: string[] = [];
  const store = files(printed);
  store.begin(KID);
  const withTasks = {
    ...sheet,
    id: 'ws-4',
    tasks: [1, 2, 3, 4].map((i) => ({
      id: 't-' + i,
      subject: 'fr',
      topic: 'Familie',
      level: 1,
      kind: 'word' as const,
      question: ['Wort <' + i + '>'],
      solutions: ['mot' + i],
      explain: '',
      hint: '',
    })),
  };
  await store.addPdf(KID, withTasks, worksheetView(withTasks, { subjectName: 'Französisch' }));
  assert.equal(await store.hasPdf(KID, 'ws-4', 'solutions'), true);
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual([inFolder('ws-4.pdf'), inFolder('ws-4-solutions.pdf')], [true, true]);
  const [task, solutions] = printed;
  assert.doesNotMatch(task, /mot1/);
  assert.match(solutions, /mot1/);
  assert.match(task, /Wort &lt;1&gt;/);
  for (const html of printed) assert.match(html, /<thead>.*<b>A7K<\/b>/);
});

test('a photo for the result is scaled, and an oversized or unreadable one is shown as a file to open', async () => {
  const store = files();
  store.begin(KID);
  const small = store.addScan(KID, 'ws-7', 1, { name: 'a.jpg', bytes: new ArrayBuffer(3) });
  const huge = store.addScan(KID, 'ws-7', 2, { name: 'b.jpg', bytes: new ArrayBuffer(25_000_001) });
  await store.commit(KID);
  store.end(KID);
  assert.equal(await store.scanPicture(KID, small), `scaled:${small}:1600`);
  assert.equal(await store.scanPicture(KID, huge), null);
  assert.equal(await store.scanPicture(KID, 'ws-7-scan-3.jpg'), null);
});

test('dropped photos are deleted only when the command saves, the others stay', async () => {
  const store = files();
  store.begin(KID);
  const first = store.addScan(KID, 'ws-6', 1, { name: 'a.jpg', bytes: new ArrayBuffer(3) });
  const added = store.addScan(KID, 'ws-6', 2, { name: 'b.jpg', bytes: new ArrayBuffer(3) });
  await store.commit(KID);
  store.end(KID);
  store.begin(KID);
  store.removeScans(KID, [added]);
  assert.equal(inFolder(added), true, 'nothing is deleted before the save');
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual([inFolder(first), inFolder(added)], [true, false]);
});

test('removing a sheet deletes its PDFs and photos only when the command saves', async () => {
  const store = files();
  store.begin(KID);
  await store.addPdf(KID, { ...sheet, id: 'ws-5' }, worksheetView(sheet, { subjectName: 'Französisch' }));
  const scan = store.addScan(KID, 'ws-5', 1, { name: 'a.png', bytes: new ArrayBuffer(3) });
  await store.commit(KID);
  store.end(KID);
  store.begin(KID);
  assert.equal(await store.scanPicture(KID, scan), `scaled:${scan}:1600`);
  assert.equal(await store.scanPicture(KID, 'ws-5-scan.heic'), null);
  store.removeAll(KID, { ...sheet, id: 'ws-5', scans: [scan] });
  store.end(KID);
  assert.deepEqual([inFolder('ws-5.pdf'), inFolder(scan)], [true, true], 'a failed command deletes nothing');
  store.begin(KID);
  store.removeAll(KID, { ...sheet, id: 'ws-5', scans: [scan] });
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual([inFolder('ws-5.pdf'), inFolder('ws-5-solutions.pdf'), inFolder(scan)], [false, false, false]);
});
