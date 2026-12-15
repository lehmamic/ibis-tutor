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
  const own = { jobId: 'job-1', materialId: 'm-1', topicId: 'tp-a' };
  w.content.words.push({ id: 'w-1', subject: 'fr', question: 'q', answer: 'a', ...own });
  w.content.words.push({ id: 'w-2', subject: 'fr', question: 'q', answer: 'a' });
  mw.materials.files.push({ id: 'm-2', source: 'text', files: [], text: 'Weg', jobId: 'job-gone', created: TODAY });
  await assert.rejects(mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' }), /Eltern/);
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' });
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-2' });
  assert.deepEqual(
    w.content.words.map((x) => x.id),
    ['w-2'],
  );
  assert.equal(w.jobs.files.get('job-1')!.status, 'rejected');
  assert.deepEqual(
    mw.materials.files.map((e) => e.id),
    ['m-1'],
  );
});

test('withdrawing material with a waiting job releases the template versions its reading proposed', async () => {
  const { w, mw, mediator } = materialMediator();
  w.jobs.files.set('job-1', waitingJob('job-1'));
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Zahlen', jobId: 'job-1', created: TODAY });
  w.library.pending('rt-1', 'job-1');
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' });
  assert.equal(w.library.pendingCount(), 0);
});
