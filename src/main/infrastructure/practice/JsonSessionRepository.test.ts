import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';
import type { Session } from '../../domain/kids/types.ts';

await useTempIbisHome('ibis-sessions-');
const storage = await import('../persistence/storage.ts');
const { JsonSessionRepository } = await import('./JsonSessionRepository.ts');

const KID = 'kim-sessions';
const folder = () => path.join(storage.kidFolder(KID), 'sessions');
const session = (subject: string): Session => ({
  subject,
  mode: 'worksheet',
  date: '2026-12-07T10:00:00.000Z',
  total: 1,
  correct: 1,
  stars: 15,
  tasks: [{ topic: 'Brüche', level: 1, correct: true, attempts: 1 }],
});

test('a new session gets its file name at once and is written only on commit', async () => {
  const repo = new JsonSessionRepository();
  assert.throws(() => repo.add(KID, session('ma')), /only inside a command/);
  repo.begin(KID);
  const first = repo.add(KID, session('ma'));
  const second = repo.add(KID, session('fr'));
  assert.notEqual(first, second, 'two sessions in the same millisecond get two files');
  await assert.rejects(fs.access(path.join(folder(), first)), 'nothing written before commit');
  await repo.commit(KID);
  repo.end(KID);
  assert.deepEqual((await repo.recent(KID, 10)).map((s) => s.subject).sort(), ['fr', 'ma']);
  assert.deepEqual([...(await repo.subjectsWithSessions(KID))].sort(), ['fr', 'ma']);
});

test('a session of a failed command is never written', async () => {
  const repo = new JsonSessionRepository();
  const before = await repo.recent(KID, 99);
  repo.begin(KID);
  repo.add(KID, session('de'));
  repo.end(KID);
  assert.equal((await repo.recent(KID, 99)).length, before.length);
});

test('a clarified task is added to the saved session on commit', async () => {
  const repo = new JsonSessionRepository();
  repo.begin(KID);
  const file = repo.add(KID, session('ma'));
  await repo.commit(KID);
  repo.end(KID);

  repo.begin(KID);
  const record = await repo.load(KID, file);
  record!.clarify({ topic: 'Brüche', level: 1, correct: true, attempts: 1 }, 15);
  assert.equal(await repo.load(KID, 'missing.json'), null);
  await assert.rejects(repo.load(KID, '../profile.json'), /Invalid session file/);
  await repo.commit(KID);
  repo.end(KID);
  const saved = JSON.parse(await fs.readFile(path.join(folder(), file), 'utf8')) as Session;
  assert.deepEqual([saved.total, saved.correct, saved.stars, saved.tasks.length], [2, 2, 30, 2]);
});

test('a session with an id gets a fixed file, so adding it again overwrites it', async () => {
  const repo = new JsonSessionRepository();
  for (const subject of ['ma', 'de']) {
    repo.begin(KID);
    assert.equal(
      repo.add(KID, session(subject), '2026-12-08T09:00:00.000Z-alone'),
      '2026-12-08T09-00-00-000Z-alone.json',
    );
    await repo.commit(KID);
    repo.end(KID);
  }
  const saved = JSON.parse(
    await fs.readFile(path.join(folder(), '2026-12-08T09-00-00-000Z-alone.json'), 'utf8'),
  ) as Session;
  assert.equal(saved.subject, 'de');
  repo.begin(KID);
  assert.throws(() => repo.add(KID, session('ma'), '../profile'), /Invalid session id/);
  repo.end(KID);
});

test('a session added in the open unit of work is readable as added until the commit', async () => {
  const repo = new JsonSessionRepository();
  assert.deepEqual(repo.added(KID), []);
  repo.begin(KID);
  repo.add(KID, session('it'));
  assert.deepEqual(
    repo.added(KID).map((s) => s.subject),
    ['it'],
  );
  await repo.commit(KID);
  assert.deepEqual(repo.added(KID), []);
  repo.end(KID);
});
