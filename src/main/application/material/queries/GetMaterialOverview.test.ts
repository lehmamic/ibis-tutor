import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeLocks } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { GetMaterialOverviewQuery, GetMaterialOverviewQueryHandler } from './GetMaterialOverview.ts';

const KID = 'kim';

test('the overview is for parents only and comes from the material store', async () => {
  const { w, mw, events } = materialMediator();
  const tree = [{ subject: 'fr' }] as never;
  mw.store.overview = async () => tree;
  const mediator = createMediator(
    [register(GetMaterialOverviewQuery, new GetMaterialOverviewQueryHandler(mw.materialDeps))],
    standardBehaviors({
      logger: { debug: () => {}, error: () => {} },
      actor: w.actor,
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [],
      events,
      eventHandlers: [],
    }),
  );
  await assert.rejects(mediator.send(GetMaterialOverviewQuery, { kidId: KID }), /Eltern/);
  w.actor.parentsOpen = true;
  assert.equal(await mediator.send(GetMaterialOverviewQuery, { kidId: KID }), tree);
});
