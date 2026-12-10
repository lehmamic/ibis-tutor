import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { FileLogFiles } from './FileLogFiles.ts';

test('saving the log writes all files into one, oldest first', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-export-'));
  fs.writeFileSync(path.join(dir, 'main.2.log'), '{"n":1}\n');
  fs.writeFileSync(path.join(dir, 'main.1.log'), '{"n":2}');
  fs.writeFileSync(path.join(dir, 'main.log'), '{"n":3}\n');
  const target = path.join(dir, 'saved.jsonl');
  const files = new FileLogFiles(dir);
  assert.equal(files.folder(), dir);
  await files.exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '{"n":1}\n{"n":2}\n{"n":3}\n');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('saving works with only the current file and with no file at all', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-log-export-'));
  const target = path.join(dir, 'saved.jsonl');
  await new FileLogFiles(dir).exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '');
  fs.writeFileSync(path.join(dir, 'main.log'), '{"n":1}\n');
  await new FileLogFiles(dir).exportTo(target);
  assert.equal(fs.readFileSync(target, 'utf8'), '{"n":1}\n');
  fs.rmSync(dir, { recursive: true, force: true });
});
