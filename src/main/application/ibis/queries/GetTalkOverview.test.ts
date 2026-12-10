import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { GetTalkOverviewQuery } from './GetTalkOverview.ts';
import { ListIbisWorksheetsQuery } from './ListIbisWorksheets.ts';

const EVENT = { at: '2026-12-07T09:00:00.000Z', text: 'Kid added homework' };

test('the overview gives the talk the kid, the journal and the new events', async () => {
  const w = ibisWorld();
  w.journal.push({ at: '2026-12-06T10:00:00.000Z', kind: 'talk', text: 'Kim mag Französisch.' });
  w.ibisEvents.push(EVENT);
  const overview = (await w.tool(GetTalkOverviewQuery, {})) as {
    kid: { nickname: string };
    page: string;
    journal: string[];
    newEvents: string[];
  };
  assert.equal(overview.kid.nickname, 'Kim');
  assert.deepEqual(overview.journal, ['2026-12-06 talk: Kim mag Französisch.']);
  assert.deepEqual(overview.newEvents, ['Kid added homework']);
  assert.ok(await w.tool(ListIbisWorksheetsQuery, {}));
});

test('the overview only notes the events on the talk and leaves them until they are handed over', async () => {
  const w = ibisWorld();
  w.ibisEvents.push(EVENT);
  await w.tool(GetTalkOverviewQuery, {});
  assert.deepEqual(w.talk.shownEvents, [EVENT]);
  assert.deepEqual(w.ibisEvents, [EVENT]);
  const again = (await w.tool(GetTalkOverviewQuery, {})) as { newEvents: string[] };
  assert.deepEqual(again.newEvents, ['Kid added homework']);
});
