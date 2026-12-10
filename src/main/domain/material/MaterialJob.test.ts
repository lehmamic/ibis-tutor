import assert from 'node:assert/strict';
import { test } from 'node:test';

import { waitingJob } from '../../../../test/fakes/practice.ts';
import { MaterialJob, MAX_JOB_ATTEMPTS, TOO_MANY_ATTEMPTS } from './MaterialJob.ts';
import type { Job } from './types.ts';

const KID = 'kim';

const running = (over: Partial<Job> = {}) =>
  MaterialJob.restore(KID, waitingJob('job-1', { status: 'running', result: undefined, ...over }));

const RESULT = waitingJob('job-1').result!;

test('a run counts its attempt and clears the last error, up to the limit', () => {
  const job = running({ attempts: 1, error: 'alt' });
  assert.equal(job.startRun(), true);
  assert.deepEqual([job.state.attempts, job.state.error, job.state.status], [2, undefined, 'running']);

  const tired = running({ attempts: MAX_JOB_ATTEMPTS });
  assert.equal(tired.startRun(), false);
  assert.deepEqual([tired.state.status, tired.state.error], ['failed', TOO_MANY_ATTEMPTS]);

  assert.equal(MaterialJob.restore(KID, waitingJob('job-1')).startRun(), false);
});

test('read material waits for the parents and tells Ibis, unless nobody needs to hear it', () => {
  const job = running();
  const place = { subjectId: 'fr', subject: 'Französisch', topics: ['Familie'], topicId: 'tp-a', suggestedTopic: 'X' };
  assert.equal(job.read({ title: 'Unité 3', result: RESULT, place }, { adults: false }), true);
  assert.deepEqual(
    [job.state.status, job.state.title, job.state.topicId, job.state.suggestedTopic],
    ['waiting', 'Unité 3', 'tp-a', 'X'],
  );
  assert.deepEqual(job.takeEvents(), [
    { type: 'MaterialRead', title: 'Unité 3', subject: 'Französisch', topics: ['Familie'], tasks: 1, adults: false },
  ]);
  assert.equal(job.read({ result: RESULT }, { adults: false }), false);

  const quiet = running();
  quiet.read({ result: RESULT }, null);
  assert.deepEqual(quiet.takeEvents(), []);

  const exercises = running({ kind: 'exercises' });
  exercises.read({ result: RESULT }, { adults: false });
  assert.deepEqual([exercises.state.status, exercises.state.title], ['waiting', 'Unité 2']);
  assert.deepEqual(exercises.takeEvents(), []);
});

test('a new place drops what Claude no longer found', () => {
  const job = running({ goalId: 'g-1', suggestedSubject: 'Musik', topicId: 'tp-a' });
  job.read({ result: RESULT, place: { subjectId: 'fr', subject: 'Französisch', topics: [] } }, null);
  assert.deepEqual(
    [job.state.goalId, job.state.suggestedSubject, job.state.topicId, job.state.suggestedTopic],
    [undefined, undefined, undefined, undefined],
  );
});

test('fail and checked change only a running job', () => {
  const job = running();
  assert.equal(job.fail('kaputt'), true);
  assert.deepEqual([job.state.status, job.state.error], ['failed', 'kaputt']);
  assert.equal(job.fail('nochmals'), false);

  const check = running({ kind: 'worksheet-check' });
  assert.equal(check.checked('Blatt A2B: 3 von 4 richtig'), true);
  assert.deepEqual([check.state.status, check.state.title], ['approved', 'Blatt A2B: 3 von 4 richtig']);
  assert.equal(running().checked(), true);
  assert.equal(MaterialJob.restore(KID, waitingJob('job-1')).checked(), false);
});

test('the topic follows a merge and goes when it is gone, but exercises keep theirs', () => {
  const merged = running({ topicId: 'tp-old' });
  merged.followTopic({ id: 'tp-new', subject: 'fr' });
  assert.equal(merged.state.topicId, 'tp-new');

  const gone = running({ topicId: 'tp-a' });
  gone.followTopic(undefined);
  assert.equal(gone.state.topicId, undefined);

  const other = running({ topicId: 'tp-a' });
  other.followTopic({ id: 'tp-a', subject: 'ma' });
  assert.equal(other.state.topicId, undefined);

  const exercises = running({ kind: 'exercises', topicId: 'tp-a' });
  exercises.followTopic(undefined);
  assert.equal(exercises.state.topicId, 'tp-a');
});

test('a job from an older version without a kind is material when it has a file or a text', () => {
  assert.equal(running({ kind: undefined, file: 'a.jpg' }).kind, 'material');
  assert.equal(running({ kind: undefined, file: '', text: 'Familie' }).kind, 'material');
  assert.equal(running({ kind: undefined, file: '' }).kind, 'exercises');
});
