// AddMaterialText.test.ts – A text as material, new exercises and a retry through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { AddMaterialTextCommand } from './AddMaterialText.ts';
import { MakeExercisesCommand } from './MakeExercises.ts';
import { RetryJobCommand } from './RetryJob.ts';

const KID = 'kim';

test('a text needs 10 to 4000 characters; new exercises tell Ibis; a retry starts only a failed job', async () => {
  const { w, mw, mediator, raised, started } = materialMediator();
  await assert.rejects(mediator.send(AddMaterialTextCommand, { kidId: KID, text: 'kurz' }), /10/);
  await mediator.send(AddMaterialTextCommand, { kidId: KID, text: 'Dezimalzahlen: Zehntel' });
  assert.equal(mw.materials.files[0].text, 'Dezimalzahlen: Zehntel');
  await assert.rejects(
    mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: 'fr', topicId: 'tp-gone' }),
    /gibt es nicht mehr/,
  );
  await mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: 'fr', topicId: 'tp-a' });
  const exercises = [...w.jobs.files.values()].find((j) => j.kind === 'exercises')!;
  assert.deepEqual([exercises.status, exercises.topicId, exercises.title], ['running', 'tp-a', 'Neue Übungen: tp-a']);
  assert.ok(raised().includes('ExercisesRequested'));
  assert.equal(started.length, 2);
  w.jobs.files.set('job-f', { ...waitingJob('job-f'), status: 'failed', error: 'kaputt', attempts: 3 });
  w.jobs.files.set('job-w', waitingJob('job-w'));
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-w' });
  await mediator.send(RetryJobCommand, { kidId: KID, jobId: 'job-f' });
  assert.deepEqual(started.slice(2), ['job-f']);
  assert.deepEqual(
    [w.jobs.files.get('job-f')!.status, w.jobs.files.get('job-f')!.attempts, w.jobs.files.get('job-f')!.error],
    ['running', 0, undefined],
  );
});
