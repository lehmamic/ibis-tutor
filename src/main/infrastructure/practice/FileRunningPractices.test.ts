import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { Practice } from '../../domain/practice/Practice.ts';

// Why here: IBIS_HOME must be set before storage.ts is loaded.
process.env.IBIS_HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-running-practices-'));

const { FileRunningPractices } = await import('./FileRunningPractices.ts');

const KID = 'kim';
const silentLogger = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const info = (startedAt: string) => ({ mode: 'learn' as const, subjectId: 'fr', topicIds: [], startedAt });

async function savedPractice() {
  const running = new FileRunningPractices(silentLogger);
  const saved = Practice.withIbis(KID, info('2026-01-01T10:00:00.000Z'));
  running.begin(KID);
  running.start(saved);
  await running.commit(KID);
  running.end(KID);
  return { running, saved };
}

test('a practice finished by a command that failed before its save is loaded again from disk', async () => {
  const { running, saved } = await savedPractice();
  running.begin(KID);
  (await running.load(KID, 'ibis'))!.finish();
  running.end(KID);
  const loaded = await running.load(KID, 'ibis');
  assert.equal(loaded?.isDone, false);
  assert.equal(loaded?.info.startedAt, saved.info.startedAt);
});

test('a practice started by a command that failed before its save leaves the saved one running', async () => {
  const { running, saved } = await savedPractice();
  running.begin(KID);
  running.start(Practice.withIbis(KID, info('2026-01-01T11:00:00.000Z')));
  running.end(KID);
  assert.equal((await running.load(KID, 'ibis'))?.info.startedAt, saved.info.startedAt);
});

test('a practice that is only peeked at is not written again when the command commits', async () => {
  const { saved } = await savedPractice();
  const running = new FileRunningPractices(silentLogger);
  const file = path.join(process.env.IBIS_HOME!, 'kids', KID, 'tutor', 'current.json');
  await fs.writeFile(file, JSON.stringify({ ...saved.toState(), marker: 'kept' }));
  running.begin(KID);
  const peeked = await running.peek(KID, 'ibis');
  await running.commit(KID);
  running.end(KID);
  assert.equal(peeked?.info.startedAt, saved.info.startedAt);
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).marker, 'kept');
});

test('a failed practice write fails the commit, and the next load reads the disk again', async () => {
  const { running, saved } = await savedPractice();
  const file = path.join(process.env.IBIS_HOME!, 'kids', KID, 'tutor', 'current.json');
  await fs.rm(file);
  await fs.mkdir(path.join(file, 'blocker'), { recursive: true });
  running.begin(KID);
  const changed = (await running.load(KID, 'ibis'))!;
  changed.markListed(['t1']);
  await assert.rejects(running.commit(KID));
  running.end(KID);
  await fs.rm(file, { recursive: true });
  await fs.writeFile(file, JSON.stringify(saved.toState()));
  const loaded = await running.load(KID, 'ibis');
  assert.notEqual(loaded, changed);
  assert.equal(loaded?.info.startedAt, saved.info.startedAt);

  running.begin(KID);
  running.start(Practice.withIbis(KID, info(saved.info.startedAt)));
  await running.commit(KID);
  running.end(KID);
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).startedAt, saved.info.startedAt);
});
