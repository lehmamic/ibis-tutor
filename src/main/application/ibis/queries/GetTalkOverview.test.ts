import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { GetTalkOverviewQuery } from './GetTalkOverview.ts';
import { ListIbisWorksheetsQuery } from './ListIbisWorksheets.ts';

test('the overview gives the talk the kid, the journal and the new events, each event only once', async () => {
  const w = ibisWorld();
  w.journal.push({ at: '2026-12-06T10:00:00.000Z', kind: 'talk', text: 'Kim mag Französisch.' });
  w.ibisEvents.push({ at: '2026-12-07T09:00:00.000Z', text: 'Kid added homework' });
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as {
    kid: { nickname: string };
    page: string;
    journal: string[];
    newEvents: string[];
  };
  assert.equal(overview.kid.nickname, 'Kim');
  assert.deepEqual(overview.journal, ['2026-12-06 talk: Kim mag Französisch.']);
  assert.deepEqual(overview.newEvents, ['Kid added homework']);
  const again = (await w.tool(GetTalkOverviewQuery, {})) as { newEvents: string[] };
  assert.deepEqual(again.newEvents, []);
  assert.ok(await w.tool(ListIbisWorksheetsQuery, {}));
});
