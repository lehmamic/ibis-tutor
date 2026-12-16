import assert from 'node:assert/strict';
import { test } from 'node:test';

import { workspaceRepositories } from '../../../../../test/fakes/workspace.ts';
import type { MissionConfirmed } from '../../../domain/workspace/events.ts';
import { RecordFollowsMissionChange } from './RecordFollowsMissionChange.ts';

const KID = 'kim';
const parts = { why: 'Ferien in Paris.', success: ['Ich bestelle selbst.'], notNow: [], frame: [] };
const at = '2026-12-16T10:00:00.000Z';

async function recordsAfter(event: MissionConfirmed) {
  const { records } = workspaceRepositories();
  records.begin(KID);
  await new RecordFollowsMissionChange(records).handle(KID, event);
  await records.commit(KID);
  records.end(KID);
  return records.of(KID);
}

test('a changed why becomes a «missionChanged» record with the old why as evidence', async () => {
  const after = { ...parts, why: 'Gymiprüfung.' };
  const [record] = await recordsAfter({ type: 'MissionConfirmed', subject: 'fr', before: parts, after, by: 'kid', at });
  assert.equal(record.kind, 'missionChanged');
  assert.equal(record.text, 'Gymiprüfung.');
  assert.equal(record.evidence, 'Vom Kind bestätigt. Vorher: Ferien in Paris.');
});

test('a changed list names the part that changed', async () => {
  const after = { ...parts, frame: ['20 Minuten'] };
  const [record] = await recordsAfter({
    type: 'MissionConfirmed',
    subject: 'fr',
    before: parts,
    after,
    by: 'parents',
    at,
  });
  assert.equal(record.text, 'Rahmen geändert.');
});

test('a first mission or an unchanged one writes no record', async () => {
  assert.deepEqual(await recordsAfter({ type: 'MissionConfirmed', subject: 'fr', after: parts, by: 'kid', at }), []);
  assert.deepEqual(
    await recordsAfter({ type: 'MissionConfirmed', subject: 'fr', before: parts, after: parts, by: 'kid', at }),
    [],
  );
});
