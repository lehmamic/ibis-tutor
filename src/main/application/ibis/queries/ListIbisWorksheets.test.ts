import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { ListIbisWorksheetsQuery } from './ListIbisWorksheets.ts';

test('the worksheets of the kid are listed for the talk, and an ended talk is refused', async () => {
  const w = ibisWorld();
  assert.deepEqual(await w.tool(ListIbisWorksheetsQuery, {}), []);
  w.worksheets.files.set('ws-1', {
    id: 'ws-1',
    code: 'AB12',
    subject: 'fr',
    created: '2026-12-09T08:00:00.000Z',
    status: 'created',
    tasks: [],
    focus: [],
    test: false,
  } as never);
  const listed = (await w.tool(ListIbisWorksheetsQuery, {})) as { id: string; created: string }[];
  assert.deepEqual(
    listed.map((s) => [s.id, s.created]),
    [['ws-1', '2026-12-09']],
  );
  await assert.rejects(w.tool(ListIbisWorksheetsQuery, {}, { kidId: 'kim', token: 'old' }), /ended/);
});
