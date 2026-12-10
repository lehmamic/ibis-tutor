import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-event-file-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const storage = await import('../persistence/storage.ts');
const { pushEvent, takeEvents } = await import('./eventFile.ts');
const KID = 'kim-events';

test('events are taken once', async () => {
  await pushEvent(KID, 'Kid added an exam');
  await pushEvent(KID, 'Kid ticked off a step');
  const events = await takeEvents(KID);
  assert.deepEqual(
    events.map((e) => e.text),
    ['Kid added an exam', 'Kid ticked off a step'],
  );
  assert.deepEqual(await takeEvents(KID), []);
});

test('an event added while events are taken is kept', async () => {
  const backlog = Array.from(
    { length: 20000 },
    (_, i) => JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'old ' + i }) + '\n',
  ).join('');
  await fs.writeFile(path.join(storage.kidFolder(KID), 'events.jsonl'), backlog);
  const taken: string[] = [];
  const take = async () => {
    for (const e of await takeEvents(KID)) taken.push(e.text);
  };
  let taking = true;
  const first = take().finally(() => {
    taking = false;
  });
  const pushed: string[] = [];
  while (taking) {
    pushed.push('new ' + pushed.length);
    await pushEvent(KID, pushed[pushed.length - 1]);
  }
  await first;
  await take();
  const fresh = taken.filter((t) => t.startsWith('new '));
  assert.equal(taken.length - fresh.length, 20000);
  assert.deepEqual(fresh, pushed);
  assert.deepEqual(await takeEvents(KID), []);
});

test('events left by a take that crashed are taken first', async () => {
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'older' }) + '\n',
  );
  await pushEvent(KID, 'newer');
  assert.deepEqual(
    (await takeEvents(KID)).map((e) => e.text),
    ['older', 'newer'],
  );
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
  assert.deepEqual(await takeEvents(KID), []);
});

test('events left by a crashed take are kept when there are no new ones', async () => {
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'only old' }) + '\n',
  );
  assert.deepEqual(
    (await takeEvents(KID)).map((e) => e.text),
    ['only old'],
  );
  assert.deepEqual(await takeEvents(KID), []);
});

test('a folder named events.jsonl is left alone and the take does not throw', async () => {
  const kid = 'kim-events-folder';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.jsonl'), { recursive: true });
  assert.deepEqual(await takeEvents(kid), []);
  assert.deepEqual(await takeEvents(kid), []);
  assert.ok((await fs.stat(path.join(folder, 'events.jsonl'))).isDirectory());
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
});

test('an unreadable events.taking.jsonl loses no new event', async () => {
  const kid = 'kim-taking-broken';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  await pushEvent(kid, 'kept');
  assert.deepEqual(await takeEvents(kid), []);
  await fs.rm(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  assert.deepEqual(
    (await takeEvents(kid)).map((e) => e.text),
    ['kept'],
  );
  assert.deepEqual(await takeEvents(kid), []);
});
