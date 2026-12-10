import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { FeedbackRecord } from '../../domain/feedback/types.ts';
import { FileFeedbackStore } from './FileFeedbackStore.ts';

const record = (
  id: string,
  status: FeedbackRecord['status'],
  createdAt = '2026-12-10T08:00:00.000Z',
): FeedbackRecord => ({
  id,
  status,
  createdAt,
  text: { kind: 'bug', title: 'Knopf fehlt', description: 'd', steps: '', actual: '', expected: '' },
  choices: { screenshot: true, log: true, details: ['app'] },
  details: [{ key: 'app', value: '1.0.0' }],
});
const tempFolder = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-feedback-')), 'feedback');

test('a feedback is saved with its screenshot and log and read back', async () => {
  const store = new FileFeedbackStore(tempFolder());
  await store.write(record('fb-1', 'draft'), { screenshot: Buffer.from('png'), log: 'line' });
  const stored = await store.read('fb-1');
  assert.deepEqual(stored?.record, record('fb-1', 'draft'));
  assert.equal(stored?.attachments.screenshot?.toString(), 'png');
  assert.equal(stored?.attachments.log, 'line');
  assert.ok(fs.existsSync(path.join(store.folderOf('fb-1'), 'screenshot.png')));
});

test('writing without an attachment removes its old file', async () => {
  const store = new FileFeedbackStore(tempFolder());
  await store.write(record('fb-1', 'draft'), { screenshot: Buffer.from('png'), log: 'line' });
  await store.write(
    { ...record('fb-1', 'sent'), choices: { screenshot: false, log: false, details: [] } },
    {
      screenshot: null,
      log: '',
    },
  );
  assert.ok(!fs.existsSync(path.join(store.folderOf('fb-1'), 'screenshot.png')));
  assert.ok(!fs.existsSync(path.join(store.folderOf('fb-1'), 'log.txt')));
});

test('a missing folder is an empty list, and a broken or foreign file is left out', async () => {
  const folder = tempFolder();
  const store = new FileFeedbackStore(folder);
  assert.deepEqual(await store.list(), []);
  await store.write(record('fb-1', 'draft'), { screenshot: null, log: '' });
  fs.mkdirSync(path.join(folder, 'fb-2'));
  fs.writeFileSync(path.join(folder, 'fb-2', 'feedback.json'), '{"broken":');
  fs.mkdirSync(path.join(folder, 'fb-3'));
  fs.writeFileSync(path.join(folder, 'fb-3', 'feedback.json'), JSON.stringify({ ...record('fb-9', 'draft') }));
  fs.writeFileSync(path.join(folder, '.DS_Store'), '');
  assert.deepEqual(
    (await store.list()).map((r) => r.id),
    ['fb-1'],
  );
  assert.equal(await store.read('fb-2'), null);
});

test('old fields are filled in, unknown detail keys are dropped', async () => {
  const folder = tempFolder();
  fs.mkdirSync(path.join(folder, 'fb-1'), { recursive: true });
  fs.writeFileSync(
    path.join(folder, 'fb-1', 'feedback.json'),
    JSON.stringify({
      id: 'fb-1',
      status: 'draft',
      createdAt: '2026-12-10T08:00:00.000Z',
      text: { kind: 'idea', title: 'Mehr Farben' },
      details: [{ key: 'name', value: 'x' }],
    }),
  );
  const stored = await new FileFeedbackStore(folder).read('fb-1');
  assert.deepEqual(stored?.record.text, {
    kind: 'idea',
    title: 'Mehr Farben',
    description: '',
    steps: '',
    actual: '',
    expected: '',
  });
  assert.deepEqual(stored?.record.details, []);
  assert.deepEqual(stored?.record.choices, { screenshot: false, log: false, details: [] });
});

test('only the newest sent feedback is kept, drafts always stay', async () => {
  const store = new FileFeedbackStore(tempFolder());
  for (let i = 1; i <= 4; i++)
    await store.write(record(`fb-${i}`, 'sent', `2026-12-0${i}T08:00:00.000Z`), { screenshot: null, log: '' });
  await store.write(record('fb-old-draft', 'draft', '2026-01-01T08:00:00.000Z'), { screenshot: null, log: '' });
  await store.pruneSent(2);
  assert.deepEqual((await store.list()).map((r) => r.id).sort(), ['fb-3', 'fb-4', 'fb-old-draft']);
});

test('feedback sent late counts as new, whenever it was written', async () => {
  const store = new FileFeedbackStore(tempFolder());
  for (let i = 2; i <= 6; i++) {
    const sentAt = `2026-12-0${i}T09:00:00.000Z`;
    await store.write(
      { ...record(`fb-${i}`, 'sent', `2026-12-0${i}T08:00:00.000Z`), sentAt },
      { screenshot: null, log: '' },
    );
  }
  const lateDraft = { ...record('fb-late', 'sent', '2026-11-01T08:00:00.000Z'), sentAt: '2026-12-09T08:00:00.000Z' };
  await store.write(lateDraft, { screenshot: null, log: '' });
  await store.pruneSent(5);
  const ids = (await store.list()).map((r) => r.id);
  assert.ok(ids.includes('fb-late'));
  assert.ok(!ids.includes('fb-2'));
  assert.equal((await store.read('fb-late'))?.record.sentAt, '2026-12-09T08:00:00.000Z');
});

test('an id with a path in it is refused', () => {
  assert.throws(() => new FileFeedbackStore(tempFolder()).folderOf('../x'));
});
