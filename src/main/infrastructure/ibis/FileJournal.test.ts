import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-journal-');
// Why: these tests write to the disk for real (fsync), like the app.
delete process.env.IBIS_FSYNC;
const storage = await import('../persistence/storage.ts');
const { appendJournal, readJournal } = await import('./FileJournal.ts');
const KID = 'kim-journal';

test('the journal returns the last entries and skips broken lines', async () => {
  for (let i = 1; i <= 12; i++) await appendJournal(KID, { kind: 'talk', text: 'note ' + i });
  await fs.appendFile(path.join(storage.kidFolder(KID), 'journal.jsonl'), '{broken\n');
  const last = await readJournal(KID, 10);
  assert.equal(last.length, 10);
  assert.equal(last[0].text, 'note 3');
  assert.equal(last[9].text, 'note 12');
  assert.ok(last[0].at);
  assert.deepEqual(await readJournal('nobody-here'), []);
});
