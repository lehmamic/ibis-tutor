import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { newLesson, readySheet } from '../../../../../test/fakes/lessons.ts';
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

test('withdrawn material withdraws the lessons that cite it, and Ibis hears it', async () => {
  const { w, mw, mediator, raised } = materialMediator();
  w.jobs.files.set('job-1', { ...waitingJob('job-1'), status: 'approved', topicId: 'tp-a' });
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  w.lessons.files.set(KID, [
    { ...newLesson('l-1'), status: 'ready', progress: { solved: [] } },
    {
      ...newLesson('l-2', { mainSource: { materialId: 'm-2', label: 'Heft' } }),
      blocks: newLesson('l-2').blocks.map((b) => ({ ...b, source: { materialId: 'm-2' } })),
      status: 'ready',
      progress: { solved: [] },
    },
  ]);
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' });
  assert.deepEqual(
    w.lessons.of(KID).map((l) => [l.id, l.status]),
    [
      ['l-1', 'withdrawn'],
      ['l-2', 'ready'],
    ],
  );
  assert.equal(raised().filter((t) => t === 'LessonWithdrawn').length, 1);
});

test('withdrawn material withdraws the sheets that cite it', async () => {
  const { w, mw, mediator, raised } = materialMediator();
  w.jobs.files.set('job-1', { ...waitingJob('job-1'), status: 'approved', topicId: 'tp-a' });
  mw.materials.files.push({ id: 'm-1', source: 'text', files: [], text: 'Familie', jobId: 'job-1', created: TODAY });
  w.references.files.set(KID, [readySheet({ id: 'rf-1' }), readySheet({ id: 'rf-2', topicId: 'tp-b', versions: [] })]);
  w.actor.parentsOpen = true;
  await mediator.send(WithdrawMaterialCommand, { kidId: KID, materialId: 'm-1' });
  assert.deepEqual(
    w.references.of(KID).map((r) => [r.id, r.status]),
    [
      ['rf-1', 'withdrawn'],
      ['rf-2', 'ready'],
    ],
  );
  assert.equal(raised().filter((t) => t === 'ReferenceWithdrawn').length, 1);
});
