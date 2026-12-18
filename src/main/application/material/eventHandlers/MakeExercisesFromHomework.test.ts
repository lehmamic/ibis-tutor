import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeworkJob } from '../../../../../test/fakes/homework.ts';
import { jobMediator } from '../../../../../test/fakes/practice.ts';
import { eventText } from '../../conversation/eventText.ts';
import { MakeExercisesFromHomework } from './MakeExercisesFromHomework.ts';

function approving(over: Parameters<typeof homeworkJob>[1] = {}) {
  const w = jobMediator(
    homeworkJob(['3.4 + 2.75 ='], { id: 'job-1', subjectId: 'fr', topicId: 'tp-a', result: undefined, ...over }),
  );
  w.eventHandlers.push(new MakeExercisesFromHomework(w.jobDeps));
  const made = () => [...w.jobs.files.values()].filter((j) => j.kind === 'exercises');
  return { ...w, made };
}

test('the approval queues exercises for the topic of the homework and puts nothing of it into the tasks', async () => {
  const w = approving();
  await w.decide();
  const [job] = w.made();
  assert.deepEqual(
    [w.made().length, job.status, job.subjectId, job.topicId, job.homeworkJobId],
    [1, 'running', 'fr', 'tp-a', 'job-1'],
  );
  assert.equal(w.job().status, 'approved');
  assert.deepEqual([...w.content.repository.tasks, ...w.content.repository.words], []);
  const approved = w.raised().find((e) => e.type === 'HomeworkApproved');
  assert.match(eventText(approved!)!, /similar exercises/);
  assert.ok(!w.raised().some((e) => e.type === 'MaterialApproved'));
});

test('a topic that the approval makes is found, too', async () => {
  const w = approving({ topicId: undefined, suggestedTopic: 'Dezimalzahlen' });
  await w.decide();
  assert.equal(w.made()[0].topicId, w.job().topicId);
  assert.match(w.made()[0].title, /Dezimalzahlen/);
});

test('a rejected homework makes no exercises', async () => {
  const w = approving();
  await w.decide({ approve: false });
  assert.deepEqual([w.job().status, w.made()], ['rejected', []]);
});
