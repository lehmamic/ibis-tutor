import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-event-file-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const storage = await import('../persistence/storage.ts');
const { dropEvents, peekEvents, pushEvent } = await import('./eventFile.ts');
const KID = 'kim-events';

const texts = async (kid = KID) => (await peekEvents(kid)).map((e) => e.text);

test('a peek leaves the events, a drop removes exactly the ones handed over', async () => {
  await pushEvent(KID, 'Kid added an exam');
  await pushEvent(KID, 'Kid ticked off a step');
  const shown = await peekEvents(KID);
  assert.deepEqual(await texts(), ['Kid added an exam', 'Kid ticked off a step']);
  await pushEvent(KID, 'Kid added homework');
  await dropEvents(KID, shown);
  assert.deepEqual(await texts(), ['Kid added homework']);
  await dropEvents(KID, shown);
  assert.deepEqual(await texts(), ['Kid added homework']);
  await dropEvents(KID, await peekEvents(KID));
  assert.deepEqual(await peekEvents(KID), []);
  await assert.rejects(fs.access(path.join(storage.kidFolder(KID), 'events.jsonl')));
});

test('an event added while events are dropped is kept', async () => {
  const backlog = Array.from({ length: 20000 }, (_, i) => ({ at: '2026-01-01T00:00:00.000Z', text: 'old ' + i }));
  await fs.writeFile(
    path.join(storage.kidFolder(KID), 'events.jsonl'),
    backlog.map((e) => JSON.stringify(e) + '\n').join(''),
  );
  let dropping = true;
  const drop = dropEvents(KID, backlog).finally(() => {
    dropping = false;
  });
  const pushed: string[] = [];
  while (dropping) {
    pushed.push('new ' + pushed.length);
    await pushEvent(KID, pushed[pushed.length - 1]);
  }
  await drop;
  assert.deepEqual(await texts(), pushed);
  await dropEvents(KID, await peekEvents(KID));
});

test('events left in events.taking.jsonl by an older version come first and are removed with the drop', async () => {
  const folder = storage.kidFolder(KID);
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'older' }) + '\n',
  );
  await pushEvent(KID, 'newer');
  assert.deepEqual(await texts(), ['older', 'newer']);
  await dropEvents(KID, await peekEvents(KID));
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
  assert.deepEqual(await peekEvents(KID), []);
});

test('a folder named events.jsonl is left alone and the peek does not throw', async () => {
  const kid = 'kim-events-folder';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.jsonl'), { recursive: true });
  assert.deepEqual(await peekEvents(kid), []);
  assert.ok((await fs.stat(path.join(folder, 'events.jsonl'))).isDirectory());
});

test('an unreadable events.taking.jsonl hides no new event', async () => {
  const kid = 'kim-taking-broken';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  await pushEvent(kid, 'kept');
  assert.deepEqual(await texts(kid), ['kept']);
  await dropEvents(kid, await peekEvents(kid));
  assert.deepEqual(await peekEvents(kid), []);
});

test('a folder named events.taking.jsonl is left alone by the drop and does not block it', async () => {
  const kid = 'kim-taking-folder';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.taking.jsonl'), { recursive: true });
  await pushEvent(kid, 'one');
  await pushEvent(kid, 'two');
  const [first] = await peekEvents(kid);
  await dropEvents(kid, [first]);
  assert.deepEqual(await texts(kid), ['two']);
  assert.ok((await fs.stat(path.join(folder, 'events.taking.jsonl'))).isDirectory());
});

test('a folder named events.jsonl does not stop the drop of events.taking.jsonl', async () => {
  const kid = 'kim-events-folder-drop';
  const folder = storage.kidFolder(kid);
  await fs.mkdir(path.join(folder, 'events.jsonl'), { recursive: true });
  await fs.writeFile(
    path.join(folder, 'events.taking.jsonl'),
    JSON.stringify({ at: '2026-01-01T00:00:00.000Z', text: 'older' }) + '\n',
  );
  await dropEvents(kid, await peekEvents(kid));
  await assert.rejects(fs.access(path.join(folder, 'events.taking.jsonl')));
  assert.ok((await fs.stat(path.join(folder, 'events.jsonl'))).isDirectory());
  assert.deepEqual(await peekEvents(kid), []);
});

test('lines with the wrong shape are skipped and gone after the next drop', async () => {
  const kid = 'kim-events-bad-shape';
  const file = path.join(storage.kidFolder(kid), 'events.jsonl');
  const good = { at: '2026-01-01T00:00:00.000Z', text: 'good' };
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, ['null', '{"text":"x"}', '{"at":1,"text":"x"}', JSON.stringify(good)].join('\n') + '\n');
  assert.deepEqual(await peekEvents(kid), [good]);
  await dropEvents(kid, [good]);
  assert.deepEqual(await peekEvents(kid), []);
  await assert.rejects(fs.access(file));
});
