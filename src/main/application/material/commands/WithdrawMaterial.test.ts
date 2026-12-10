// WithdrawMaterial.test.ts – Withdrawing material through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { WithdrawMaterialCommand } from './WithdrawMaterial.ts';

const KID = 'kim';

test('withdrawn material leaves practising and its job is rejected; an entry without its job just goes', async () => {
  const { w, mw, mediator } = materialMediator();
  w.jobs.files.set('job-1', { ...waitingJob('job-1'), status: 'approved', topicId: 'tp-a' });
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  mw.materials.files.push({ id: 'm-2', source: 'text', files: [], text: 'Weg', jobId: 'job-gone', created: TODAY });
  await assert.rejects(mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' }), /Eltern/);
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' });
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-2' });
  assert.deepEqual(mw.store.removed, ['m-1', 'm-2']);
  assert.equal(w.jobs.files.get('job-1')!.status, 'rejected');
  assert.deepEqual(
    mw.materials.files.map((e) => e.id),
    ['m-1'],
  );
});
