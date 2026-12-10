import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import { eventText } from '../../../infrastructure/events/eventText.ts';
import { RecordJobResultCommand } from './RecordJobResult.ts';

const KID = 'kim';
const RESULT = waitingJob('job-1').result!;

function running(job: Parameters<typeof jobMediator>[0] = {}) {
  const w = jobMediator({ status: 'running', result: undefined, ...job });
  w.actor.actor = 'app';
  const record = (input: Record<string, unknown> = {}) =>
    w.mediator.send(RecordJobResultCommand, { kidId: KID, jobId: 'job-1', result: RESULT, ...input });
  return { ...w, record };
}

test('read material waits for the parents, and Ibis hears what came', async () => {
  const w = running();
  assert.equal(await w.record({ title: 'Unité 3', reading: { subject: 'fr', topics: [' Familie ', ''] } }), true);
  assert.deepEqual(
    [w.job().status, w.job().title, w.job().subject, w.job().topics, w.job().result?.tasks.length],
    ['waiting', 'Unité 3', 'Französisch', ['Familie'], 1],
  );
  assert.equal(w.raised().length, 1);
  assert.match(eventText(w.raised()[0])!, /Unité 3/);
  assert.equal(await w.record(), false);
});

test("Claude's answer places the material: a known topic by id or name, a goal, else a suggested name", async () => {
  const byId = running();
  await byId.record({ reading: { subject: 'fr', topic: 'tp-b', goalId: 'g-1' } });
  assert.deepEqual([byId.job().topicId, byId.job().suggestedTopic, byId.job().goalId], ['tp-b', 'tp-b', 'g-1']);

  const byName = running();
  await byName.record({ reading: { subject: 'fr', suggestedTopic: 'TP-A' } });
  assert.equal(byName.job().topicId, 'tp-a');

  const fresh = running();
  await fresh.record({ reading: { subject: 'fr', suggestedTopic: 'Zahlen', goalId: 'g-9' } });
  assert.deepEqual(
    [fresh.job().topicId, fresh.job().suggestedTopic, fresh.job().goalId],
    [undefined, 'Zahlen', undefined],
  );

  const unknown = running();
  await unknown.record({ reading: { subject: 'musik', suggestedSubject: 'Musik' } });
  assert.deepEqual([unknown.job().subjectId, unknown.job().suggestedSubject], ['', 'Musik']);
});

test('a topic the kid chose stays, and a merged topic is followed', async () => {
  const chosen = running({ chosen: 'topic', topicId: 'tp-b' });
  await chosen.record({ reading: { subject: 'fr', topic: 'tp-a' } });
  assert.equal(chosen.job().topicId, 'tp-b');

  const merged = running({ chosen: 'topic', topicId: 'tp-old' });
  merged.topics.topics.push({
    id: 'tp-old',
    subject: 'fr',
    name: 'Alt',
    status: 'active',
    created: '',
    mergedInto: 'tp-a',
  });
  await merged.record({ reading: { subject: 'fr' } });
  assert.equal(merged.job().topicId, 'tp-a');
});

test('exercises wait without a word to Ibis', async () => {
  const w = running({ kind: 'exercises', topicId: 'tp-a' });
  await w.record({ title: 'anders' });
  assert.deepEqual([w.job().status, w.job().title, w.job().topicId], ['waiting', 'Unité 2', 'tp-a']);
  assert.deepEqual(w.raised(), []);
});

test("the adults' own material is approved at once, without MaterialRead", async () => {
  const w = running();
  w.mode.adults = true;
  w.mode.adultProfile = KID;
  await w.record({ reading: { subject: 'fr', topic: 'tp-a' } });
  assert.equal(w.job().status, 'approved');
  assert.deepEqual(w.jobContent.added, ['job-1']);
  assert.deepEqual(
    w.raised().map((e) => e.type),
    ['MaterialApproved'],
  );

  const kid = running();
  kid.mode.adults = true;
  kid.mode.adultProfile = 'someone-else';
  await kid.record();
  assert.equal(kid.job().status, 'waiting');
  assert.deepEqual(
    kid.raised().map((e) => [e.type, (e as { adults?: boolean }).adults]),
    [['MaterialRead', true]],
  );
});

test('a job that is gone (a deleted profile) writes nothing', async () => {
  const w = running();
  w.jobs.files.delete('job-1');
  assert.equal(await w.record(), false);
  assert.equal(w.jobs.files.size, 0);
  assert.deepEqual(w.raised(), []);
});
