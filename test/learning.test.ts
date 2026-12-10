// learning.test.ts – Files that remember the learning: journal, events and worksheets.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-learning-'));
process.env.IBIS_HOME = home; // must be set before storage.ts is loaded
delete process.env.IBIS_FSYNC; // these tests write to the disk for real (fsync), like the app
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const learning = {
  ...(await import('../src/main/infrastructure/events/eventFile.ts')),
  ...(await import('../src/main/infrastructure/ibis/FileJournal.ts')),
  ...(await import('../src/main/infrastructure/worksheets/JsonWorksheetRepository.ts')),
  ...(await import('../src/main/infrastructure/system/ids.ts')),
};
const KID = 'kim-learning';

test('the journal returns the last entries and skips broken lines', async () => {
  for (let i = 1; i <= 12; i++) await learning.appendJournal(KID, { kind: 'talk', text: 'note ' + i });
  await fs.appendFile(path.join(storage.kidFolder(KID), 'journal.jsonl'), '{broken\n');
  const last = await learning.readJournal(KID, 10);
  assert.equal(last.length, 10);
  assert.equal(last[0].text, 'note 3');
  assert.equal(last[9].text, 'note 12');
  assert.ok(last[0].at);
  assert.deepEqual(await learning.readJournal('nobody-here'), []);
});

test('events are taken once', async () => {
  await learning.pushEvent(KID, 'Kid added an exam');
  await learning.pushEvent(KID, 'Kid ticked off a step');
  const events = await learning.takeEvents(KID);
  assert.deepEqual(
    events.map((e) => e.text),
    ['Kid added an exam', 'Kid ticked off a step'],
  );
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test('an event added while events are taken is kept', async () => {
  const backlog = Array.from(
    { length: 20000 },
    (_, i) => JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'old ' + i }) + '\n',
  ).join('');
  await fs.writeFile(path.join(storage.kidFolder(KID), 'events.jsonl'), backlog);
  const taken: string[] = [];
  const take = async () => {
    for (const e of await learning.takeEvents(KID)) taken.push(e.text);
  };
  let taking = true;
  const first = take().finally(() => {
    taking = false;
  });
  const pushed: string[] = [];
  while (taking) {
    pushed.push('new ' + pushed.length);
    await learning.pushEvent(KID, pushed[pushed.length - 1]);
  }
  await first;
  await take();
  const fresh = taken.filter((t) => t.startsWith('new '));
  assert.equal(taken.length - fresh.length, 20000);
  assert.deepEqual(fresh, pushed);
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test('events left by a take that crashed are taken first', async () => {
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'older' }) + '\n',
  );
  await learning.pushEvent(KID, 'newer');
  assert.deepEqual(
    (await learning.takeEvents(KID)).map((e) => e.text),
    ['older', 'newer'],
  );
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test('events left by a crashed take are kept when there are no new ones', async () => {
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'only old' }) + '\n',
  );
  assert.deepEqual(
    (await learning.takeEvents(KID)).map((e) => e.text),
    ['only old'],
  );
  assert.deepEqual(await learning.takeEvents(KID), []);
});

test('a folder named events.jsonl is left alone and the take does not throw', async () => {
  const kid = 'kim-events-folder';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.jsonl'), { recursive: true });
  assert.deepEqual(await learning.takeEvents(kid), []);
  assert.deepEqual(await learning.takeEvents(kid), []);
  assert.ok((await fs.stat(path.join(folder, 'events.jsonl'))).isDirectory());
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
});

test('an unreadable events.taking.jsonl loses no new event', async () => {
  const kid = 'kim-taking-broken';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  await learning.pushEvent(kid, 'kept');
  assert.deepEqual(await learning.takeEvents(kid), []);
  await fs.rm(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  assert.deepEqual(
    (await learning.takeEvents(kid)).map((e) => e.text),
    ['kept'],
  );
  assert.deepEqual(await learning.takeEvents(kid), []);
});

test('writeJson writes the whole file and leaves no temporary file', async () => {
  const folder = path.join(home, 'atomic', 'new-folder');
  const file = path.join(folder, 'data.json');
  await storage.writeJson(file, { a: 1, list: [1, 2, 3] });
  await storage.writeJson(file, { a: 2 });
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), { a: 2 });
  assert.deepEqual(await fs.readdir(folder), ['data.json']);
});

test('a failed atomic write leaves no temporary file', async () => {
  const folder = path.join(home, 'atomic-fail');
  await fs.mkdir(path.join(folder, 'target'), { recursive: true });
  await assert.rejects(storage.writeFileAtomic(path.join(folder, 'target'), 'text'));
  assert.deepEqual(await fs.readdir(folder), ['target']);
});

test('appendDurable adds lines in order', async () => {
  const file = path.join(home, 'append', 'lines.jsonl');
  for (const n of ['one\n', 'two\n', 'three\n']) await storage.appendDurable(file, n);
  assert.equal(await fs.readFile(file, 'utf8'), 'one\ntwo\nthree\n');
});

test('worksheets are only read with a safe id', async () => {
  await assert.rejects(learning.readWorksheet(KID, '../x'));
  assert.equal(await learning.readWorksheet(KID, 'ws-nothing'), null);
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
  await learning.writeWorksheet(KID, sheet);
  assert.equal((await learning.readWorksheet(KID, 'ws-1'))?.code, 'A7K');
});

test('new ids are unique even in the same millisecond', () => {
  const ids = new Set(Array.from({ length: 1000 }, () => learning.newId('g')));
  assert.equal(ids.size, 1000);
  assert.match([...ids][0], /^g-[a-z0-9-]+$/);
});

test('telling an event never throws, also when it cannot be saved', async () => {
  const { JsonlEventLog } = await import('../src/main/infrastructure/events/JsonlEventLog.ts');
  const errors: unknown[] = [];
  const log = new JsonlEventLog({
    debug: () => {},
    error: (...args: unknown[]) => {
      errors.push(args);
    },
  });
  await log.tell('../not-a-kid', { type: 'ProfileChanged', nickname: 'Kim' });
  await log.tell('kim', { type: 'NoSuchEvent' } as never);
  assert.equal(errors.length, 1, 'an event without a text is logged');
});

test('an event the app raises for itself (JobQueued) never reaches Ibis and is no error', async () => {
  const { JsonlEventLog } = await import('../src/main/infrastructure/events/JsonlEventLog.ts');
  const errors: string[] = [];
  const log = new JsonlEventLog({
    debug: () => {},
    error: (m: string) => {
      errors.push(m);
    },
  });
  await learning.takeEvents(KID);
  await log.write(KID, [
    { type: 'JobQueued', jobId: 'job-1', news: 'inbox' } as never,
    { type: 'SubjectAdded', subjectId: 'ma', name: 'Mathe' } as never,
  ]);
  const taken = await learning.takeEvents(KID);
  assert.equal(taken.length, 1);
  assert.doesNotMatch(taken[0].text, /job-1/);
  assert.deepEqual(errors, []);
});
