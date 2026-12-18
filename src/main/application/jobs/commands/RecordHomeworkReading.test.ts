import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { eventText } from '../../../application/conversation/eventText.ts';
import { NO_HOMEWORK } from '../../../domain/material/cleanHomework.ts';
import { RecordHomeworkReadingCommand } from './RecordHomeworkReading.ts';

const KID = 'kim';
const ANSWER = {
  title: 'Dezimalzahlen',
  subject: 'fr',
  suggestedTopic: 'Dezimalzahlen',
  tasks: [
    { n: '1', question: '3.4 + 2.75 =', reading: 'clear', solutions: ['6.15'] },
    { n: '2', question: '8 · 7 =', reading: 'unsure' },
  ],
};

function reading(ask?: string) {
  const w = jobMediator({
    kind: 'photo-reading',
    status: 'running',
    result: undefined,
    homework: ask ? { ask } : {},
  });
  w.actor.actor = 'app';
  const record = (answer: Record<string, unknown> = ANSWER) =>
    w.mediator.send(RecordHomeworkReadingCommand, { kidId: KID, jobId: 'job-1', answer });
  return { ...w, record };
}

test('the transcription waits for the parents, without a result, and Ibis hears of it at once', async () => {
  const w = reading('Nummer 1');
  assert.equal(await w.record(), true);
  const job = w.job();
  assert.deepEqual(
    [job.status, job.title, job.subjectId, job.suggestedTopic, job.result],
    ['waiting', 'Dezimalzahlen', 'fr', 'Dezimalzahlen', undefined],
  );
  assert.deepEqual(
    job.homework?.reading?.tasks.map((t) => t.question),
    ['3.4 + 2.75 =', '8 · 7 ='],
  );
  assert.doesNotMatch(JSON.stringify(job), /6\.15/);
  const [event] = w.raised();
  assert.deepEqual(event, {
    type: 'HomeworkRead',
    jobId: 'job-1',
    title: 'Dezimalzahlen',
    tasks: 2,
    unsure: 1,
    ask: 'Nummer 1',
  });
  assert.match(eventText(event)!, /get_photo_reading.*never a result.*Nummer 1/);
  assert.equal(await w.record(), false, 'only a running job is recorded');
});

test('a sentence for Ibis fits into an event even when the kid wrote a lot', async () => {
  const w = reading('x'.repeat(300));
  await w.record();
  assert.ok(eventText(w.raised()[0])!.length <= 300);
});

test('a photo without a maths exercise is refused with a message for the kid', async () => {
  const w = reading();
  await assert.rejects(w.record({ title: 'Voci', tasks: [] }), { message: NO_HOMEWORK });
  assert.equal(w.job().status, 'running');
});

test('a job of another kind is left alone', async () => {
  const w = jobMediator({ status: 'running' });
  w.actor.actor = 'app';
  assert.equal(
    await w.mediator.send(RecordHomeworkReadingCommand, { kidId: KID, jobId: 'job-1', answer: ANSWER }),
    false,
  );
});
