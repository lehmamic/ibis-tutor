import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-material-files-');
const { kidFolder } = await import('../persistence/storage.ts');
const { FileMaterialStore, savedMaterial } = await import('./FileMaterialStore.ts');
const { GUESSED_PAGES } = await import('../jobs/pdfPages.ts');
const KID = 'kim-material';

const saved = () => {
  const folder = path.join(kidFolder(KID), 'material');
  return fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => !n.endsWith('.tmp')) : [];
};

test('uploads get their names at once and are written when the command saves', async () => {
  const store = new FileMaterialStore();
  store.begin(KID);
  const names = store.addUpload(KID, [
    { name: 'seite.jpg', bytes: new ArrayBuffer(2) },
    { name: 'seite.jpg', bytes: new ArrayBuffer(3) },
  ]);
  assert.equal(new Set(names).size, 2);
  assert.ok(names.every((n) => n.endsWith('~seite.jpg')));
  assert.deepEqual(saved(), []);
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual(saved().sort(), [...names].sort());
});

test('an upload whose command fails leaves no file', async () => {
  const before = saved().length;
  const store = new FileMaterialStore();
  store.begin(KID);
  store.addUpload(KID, [{ name: 'weg.pdf', bytes: new ArrayBuffer(2) }]);
  store.end(KID);
  await store.commit(KID);
  assert.equal(saved().length, before);
});

test('material is added only inside a command', () => {
  assert.throws(
    () => new FileMaterialStore().addUpload(KID, [{ name: 'a.jpg', bytes: new ArrayBuffer(1) }]),
    /only inside a command/,
  );
});

test('a photo gets a small preview, a PDF, a missing file and a strange name none', async () => {
  const store = new FileMaterialStore();
  store.begin(KID);
  const [photo, pdf] = store.addUpload(KID, [
    { name: 'blatt.png', bytes: new Uint8Array([1, 2, 3]).buffer },
    { name: 'buch.pdf', bytes: new ArrayBuffer(2) },
  ]);
  await store.commit(KID);
  store.end(KID);
  assert.equal(await store.preview(KID, photo), 'data:image/png;base64,AQID');
  assert.equal(await store.preview(KID, pdf), null);
  assert.equal(await store.preview(KID, 'weg.jpg'), null);
  assert.equal(await store.preview(KID, '../../profile.jpg'), null);
});

test('saved material gives the paths Claude reads and the page count, or null when a file is gone', async () => {
  const store = new FileMaterialStore();
  store.begin(KID);
  const [photo, pdf] = store.addUpload(KID, [
    { name: 'blatt.jpg', bytes: new ArrayBuffer(1) },
    { name: 'buch.pdf', bytes: new ArrayBuffer(1) },
  ]);
  await store.commit(KID);
  store.end(KID);
  assert.deepEqual(await savedMaterial(KID, [photo, `sub/${pdf}`]), {
    files: [photo, pdf],
    paths: [`material/${photo}`, `material/${pdf}`],
    pages: 1 + GUESSED_PAGES,
  });
  assert.equal(await savedMaterial(KID, [photo, 'weg.jpg']), null);
});
