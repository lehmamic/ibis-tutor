import assert from 'node:assert/strict';
import { test } from 'node:test';

import { materialMediator } from '../../../../../test/fakes/materials.ts';
import { MakeExercisesCommand } from './MakeExercises.ts';

const KID = 'kim';

test('new exercises for a topic start a job and tell Ibis', async () => {
  const { w, mediator, raised, started } = materialMediator();
  await mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: 'fr', topicId: 'tp-a' });
  const exercises = [...w.jobs.files.values()].find((j) => j.kind === 'exercises')!;
  assert.deepEqual([exercises.status, exercises.topicId, exercises.title], ['running', 'tp-a', 'Neue Übungen: tp-a']);
  assert.ok(raised().includes('ExercisesRequested'));
  assert.deepEqual(started, [exercises.id]);
});

test('exercises for a topic that is gone are refused', async () => {
  const { w, mediator, started } = materialMediator();
  await assert.rejects(
    mediator.send(MakeExercisesCommand, { kidId: KID, subjectId: 'fr', topicId: 'tp-gone' }),
    /gibt es nicht mehr/,
  );
  assert.equal(w.jobs.files.size, 0);
  assert.equal(started.length, 0);
});
