import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { GetRepresentationStatsQuery } from './GetRepresentationStats.ts';

test('the parents see per template how many tasks use it and how often it was reported', async () => {
  const w = representationWorld();
  w.library.approve('rt-1', 'Zahlenstrahl', NUMBER_LINE);
  const source = { id: 'rt-1', version: 1 };
  w.addTask({ id: 't-1', representation: { template: NUMBER_LINE, values: { to: 40 }, source } });
  w.addTask({ id: 't-2', representation: { template: NUMBER_LINE, values: { to: 40 } } });
  w.addTask({ id: 't-3', original: 'job-1-0.png' });
  w.addTask({ id: 't-4', graphic: { type: 'svg', svg: '<svg/>', alt: 'x' } as never });
  w.job('job-9', { kind: 'representation', revision: { taskId: 't-1', templateId: 'rt-1', version: 1 } });
  const stats = await w.mediator.send(GetRepresentationStatsQuery, {});
  assert.deepEqual(stats.templates, [
    { id: 'rt-1', name: 'Zahlenstrahl', versions: 1, pending: 0, tasks: 1, reports: 1 },
  ]);
  assert.deepEqual([stats.fallbacks, stats.traced, stats.unlinked], [1, 1, 1]);
  w.actor.parentsOpen = false;
  await assert.rejects(w.mediator.send(GetRepresentationStatsQuery, {}));
  void KID;
});
