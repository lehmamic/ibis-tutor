import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { archiveLog, LOG_FILE, LOG_FILES_KEPT, logFilesOldestFirst } from './logFiles.ts';

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-logs-'));

test('archiving shifts the files and keeps at most five', () => {
  const dir = folder();
  const current = path.join(dir, LOG_FILE);
  for (let round = 1; round <= 7; round++) {
    fs.writeFileSync(current, `round ${round}\n`);
    archiveLog(current);
  }
  fs.writeFileSync(current, 'round 8\n');
  const files = logFilesOldestFirst(dir);
  assert.equal(files.length, LOG_FILES_KEPT);
  assert.deepEqual(
    files.map((f) => fs.readFileSync(f, 'utf8').trim()),
    ['round 4', 'round 5', 'round 6', 'round 7', 'round 8'],
  );
  assert.deepEqual(fs.readdirSync(dir).sort(), ['main.1.log', 'main.2.log', 'main.3.log', 'main.4.log', 'main.log']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('an empty log folder has no files', () => {
  const dir = folder();
  assert.deepEqual(logFilesOldestFirst(dir), []);
  assert.deepEqual(logFilesOldestFirst(path.join(dir, 'missing')), []);
  fs.rmSync(dir, { recursive: true, force: true });
});
