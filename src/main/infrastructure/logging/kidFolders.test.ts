import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { kidFolderNames } from './kidFolders.ts';

test('the kid folders of the data folder and the old data folder are listed once each', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-kid-folders-'));
  const home = path.join(root, 'home');
  const legacy = path.join(root, 'legacy');
  fs.mkdirSync(path.join(home, 'kids', 'levin-mxgsiyob'), { recursive: true });
  fs.mkdirSync(path.join(legacy, 'kids', 'levin-mxgsiyob'), { recursive: true });
  fs.mkdirSync(path.join(legacy, 'kids', 'mia-mxhqtwab'), { recursive: true });
  fs.writeFileSync(path.join(home, 'kids', 'notes.txt'), '');
  const names = await kidFolderNames([home, legacy, null, path.join(root, 'missing')]);
  assert.deepEqual(names.sort(), ['levin-mxgsiyob', 'mia-mxhqtwab']);
});
