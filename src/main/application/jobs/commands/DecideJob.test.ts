import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jobMediator, waitingJob } from '../../../../../test/fakes/practice.ts';
import { find, sourceJob, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { eventText } from '../../../application/conversation/eventText.ts';
import { DEFAULT_TOPIC } from '../../../domain/topics/Topic.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { NEEDS_SUBJECT } from '../decide.ts';
import { DecideJobCommand } from './DecideJob.ts';

test('only the parents decide', async () => {
  const w = jobMediator();
  w.actor.parentsOpen = false;
  await assert.rejects(w.decide(), new RegExp(PARENTS_NEEDED));
  assert.equal(w.job().status, 'waiting');
  w.actor.actor = 'ibis';
  w.actor.parentsOpen = true;
  await assert.rejects(w.decide(), new RegExp(PARENTS_NEEDED));
});

test('a job id that is no job id fails, a job that is not there decides nothing', async () => {
  const w = jobMediator();
  await assert.rejects(w.decide({ jobId: '../profile' }), /job id/);
  assert.equal(await w.decide({ jobId: 'job-9' }), false);
});

test('approved: words and tasks go into practising once, and Ibis hears what can be practised', async () => {
  const w = jobMediator({ topicId: 'tp-a' });
  assert.equal(await w.decide(), true);
  assert.equal(await w.decide(), false);
  assert.deepEqual(
    [...w.content.words, ...w.content.tasks].map((x) => [x.jobId, x.topicId]),
    [
      ['job-1', 'tp-a'],
      ['job-1', 'tp-a'],
    ],
  );
  assert.deepEqual([w.job().status, w.job().topicId], ['approved', 'tp-a']);
  assert.deepEqual(w.raised().map(eventText), [
    'The parents approved material "Unité 2" (Französisch): 1 tasks and 1 words can be practised now.',
  ]);
});

test('without a topic the job gets the one it suggested, else the default topic', async () => {
  const named = jobMediator({ suggestedTopic: 'Familie' });
  await named.decide();
  const made = named.topics.topics.find((t) => t.id === named.job().topicId);
  assert.deepEqual([made?.name, made?.subject, named.job().suggestedTopic], ['Familie', 'fr', undefined]);

  const plain = jobMediator();
  await plain.decide();
  assert.equal(plain.topics.topics.find((t) => t.id === plain.job().topicId)?.name, DEFAULT_TOPIC);
});

test('approved: the objectives of the page are kept on the topic, once', async () => {
  const w = jobMediator({ topicId: 'tp-a' });
  w.job().result!.goals = ['Ich kann meine Familie vorstellen.', 'ich kann meine familie vorstellen.'];
  await w.decide();
  assert.deepEqual(w.topics.topics.find((t) => t.id === 'tp-a')?.objectives, ['Ich kann meine Familie vorstellen.']);
});

test('a closed topic is current again when new material comes', async () => {
  const w = jobMediator({ topicId: 'tp-b' });
  w.topics.topics.find((t) => t.id === 'tp-b')!.status = 'done';
  await w.decide();
  assert.equal(w.topics.topics.find((t) => t.id === 'tp-b')?.status, 'active');
});

test('material without a subject needs a name for a new one', async () => {
  const w = jobMediator({ subjectId: '', subject: '', suggestedSubject: 'Musik' });
  await assert.rejects(w.decide(), new RegExp(NEEDS_SUBJECT));
  assert.equal(w.job().status, 'waiting');
  await w.decide({ newSubject: { name: 'Musik', color: '#123456' } });
  assert.deepEqual([w.job().subjectId, w.job().subject, w.job().status], ['musik', 'Musik', 'approved']);
});

test('material for a goal whose topics it does not fit: Ibis asks the kid', async () => {
  const w = jobMediator({ topicId: 'tp-b', goalId: 'g-1' });
  await w.decide();
  assert.equal(w.raised().length, 2);
  assert.match(eventText(w.raised()[1])!, /^Ask the kid whether goal g-1 should practise topic tp-b \("tp-b"\) too/);
  const fits = jobMediator({ topicId: 'tp-a', goalId: 'g-1' });
  await fits.decide();
  assert.equal(fits.raised().length, 1);
});

test('rejected: nothing is added, and a topic only this material made goes away', async () => {
  const w = jobMediator({ topicId: 'tp-x' });
  assert.equal(await w.decide({ approve: false }), true);
  assert.equal(w.job().status, 'rejected');
  assert.deepEqual([w.content.words, w.content.tasks], [[], []]);
  assert.ok(!w.topics.topics.some((t) => t.id === 'tp-x'));
  const kept = jobMediator({ topicId: 'tp-a' });
  await kept.decide({ approve: false });
  assert.ok(kept.topics.topics.some((t) => t.id === 'tp-a'));
});

test('approval writes the topic first: when the topics fail to save, the job still waits and nothing was added', async () => {
  const w = jobMediator({ suggestedTopic: 'Familie' });
  const commit = w.topics.commit.bind(w.topics);
  w.topics.commit = async () => {
    throw new Error('disk full');
  };
  await assert.rejects(w.decide(), /disk full/);
  assert.equal(w.job().status, 'waiting');
  assert.deepEqual([w.content.words, w.content.tasks], [[], []]);
  assert.ok(!w.topics.topics.some((t) => t.name === 'Familie'));

  w.topics.commit = commit;
  assert.equal(await w.decide(), true);
  assert.deepEqual([w.content.words.length, w.content.tasks.length], [1, 1]);
  assert.equal(w.topics.topics.filter((t) => t.name === 'Familie').length, 1);
  assert.equal(w.topics.topics.find((t) => t.id === w.job().topicId)?.name, 'Familie');
});

test('a maths job that waited since before the check can still be approved', async () => {
  const result = waitingJob('x').result!;
  const w = jobMediator({ subjectId: 'ma', subject: 'Mathe', result });
  w.subjects.subjects = [...w.subjects.subjects, { ...w.subjects.subjects[0], id: 'ma', name: 'Mathe' }];
  assert.equal(await w.decide(), true);
  assert.equal(w.content.tasks.length, 1);
});

test('yes to a find: it becomes a source with its «use for» line; the kid may open it only when allowed', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-1'));
  s.put(sourceJob('job-2'));
  s.w.actor.parentsOpen = true;
  await s.mediator.send(DecideJobCommand, { kidId: 'kim', jobId: 'job-1', approve: true, kidMayOpen: true });
  await s.mediator.send(DecideJobCommand, { kidId: 'kim', jobId: 'job-2', approve: true });
  const [one, two] = ['job-1', 'job-2'].map((id) => s.w.jobs.files.get(id)!);
  assert.deepEqual([one.status, one.find?.kidMayOpen, two.find?.kidMayOpen], ['approved', true, false]);
  assert.equal(s.w.sourceNotes.of('kim').purposes['m-job-1'], 'Brüche mit Bildern erklären');
  const approved = s.raised().filter((e) => e.type === 'SourceApproved');
  assert.deepEqual(approved[0], {
    type: 'SourceApproved',
    materialId: 'm-job-1',
    title: 'Brüche verstehen',
    subject: 'ma',
    topicId: 'tp-b',
    by: 'parents',
  });
  assert.ok(!s.raised().some((e) => e.type === 'MaterialApproved'));
});

test('no to a find: its address goes on the list of rejected pages, and Ibis hears it without the address', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-1', { find: find('https://Example.ch/seite#oben') }));
  s.w.actor.parentsOpen = true;
  await s.mediator.send(DecideJobCommand, { kidId: 'kim', jobId: 'job-1', approve: false });
  assert.equal(s.w.jobs.files.get('job-1')!.status, 'rejected');
  assert.deepEqual(s.w.sourceNotes.of('kim').rejected, ['https://example.ch/seite']);
  assert.deepEqual(
    s.raised().find((e) => e.type === 'SourceRejected'),
    {
      type: 'SourceRejected',
      subject: 'ma',
      topicId: 'tp-b',
    },
  );
});

test('the languages of a material reach the subject with the approval, never with a rejection', async () => {
  const GREEK = { tag: 'el-GR', name: 'Griechisch', letters: ['ά'] };
  const withGreek = () => ({ result: { ...waitingJob('job-1').result!, languages: [GREEK] } });
  const refused = jobMediator(withGreek());
  await refused.decide({ approve: false });
  assert.equal(refused.subjects.subjects[0].languages, undefined);

  const w = jobMediator(withGreek());
  await w.decide();
  assert.deepEqual(w.subjects.subjects[0].languages, [GREEK]);
  assert.equal(w.content.words[0].answerLang, 'el-GR', 'an untagged word is in the main language of its subject');
});
