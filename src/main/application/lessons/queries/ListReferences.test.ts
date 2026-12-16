import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, lessonWorld, mockExam, readySheet } from '../../../../../test/fakes/lessons.ts';
import { waitingJob } from '../../../../../test/fakes/practice.ts';
import { ListReferencesQuery } from './ListReferences.ts';

const referenceJob = (id: string, topicId: string, status: 'running' | 'waiting') => ({
  ...waitingJob(id),
  kind: 'reference' as const,
  status,
  topicId,
  title: 'Spickzettel: Zahlen',
  reference: { request: { reason: 'neu' }, lessonIds: [] },
});

test('the subject lists the sheets of its topics with their versions, and sheets still written', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  w.topics.topics.push({ ...w.topics.topics[0], id: 'tp-c', name: 'Zahlen' });
  w.references.files.set(KID, [readySheet({}, 2)]);
  w.jobs.files.set('job-x', referenceJob('job-x', 'tp-c', 'running'));
  const { mockExam: closed, items } = await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' });
  assert.equal(closed, false);
  assert.deepEqual(
    items.map((r) => [r.topicId, r.status, r.pending, r.title, r.version, r.versions.length]),
    [
      ['tp-a', 'ready', null, 'Die Familie 2', 2, 2],
      ['tp-c', null, 'writing', 'Spickzettel: Zahlen', undefined, 0],
    ],
  );
  assert.equal(items[0].id, 'rf-1');
  assert.deepEqual((await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'ma' })).items, []);
});

test('a ready sheet stays ready while Ibis writes its next version', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet()]);
  w.jobs.files.set('job-x', referenceJob('job-x', 'tp-a', 'waiting'));
  const { items } = await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(
    items.map((r) => [r.status, r.pending, r.version]),
    [['ready', 'waiting', 1]],
  );
});

test('a withdrawn sheet is listed as withdrawn with all its versions for the parents', async () => {
  const w = lessonWorld();
  w.actor.parentsOpen = true;
  w.references.files.set(KID, [readySheet({ status: 'withdrawn' }, 2)]);
  const { items } = await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(
    items.map((r) => [r.status, r.pending, r.versions.length]),
    [['withdrawn', null, 2]],
  );
});

test('the list says when a mock exam runs', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet()]);
  mockExam(w);
  assert.equal((await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' })).mockExam, true);
});

test('the child sees only ready or pending sheets, without versions and missing notes', async () => {
  const w = lessonWorld();
  w.topics.topics.push({ ...w.topics.topics[0], id: 'tp-c', name: 'Zahlen' });
  const sheet = readySheet({}, 2);
  sheet.versions[1].missing = [{ block: 'Bild', why: 'fehlt' }];
  w.references.files.set(KID, [sheet, readySheet({ id: 'rf-2', topicId: 'tp-c', status: 'withdrawn' })]);
  const { items } = await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' });
  assert.deepEqual(
    items.map((r) => [r.topicId, r.status, r.versions.length, r.missing.length]),
    [['tp-a', 'ready', 0, 0]],
  );
});

test('during a mock exam the child gets no sheet, the parents still get all', async () => {
  const w = lessonWorld();
  w.references.files.set(KID, [readySheet()]);
  mockExam(w);
  assert.deepEqual((await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' })).items, []);
  w.actor.parentsOpen = true;
  assert.equal((await w.mediator.send(ListReferencesQuery, { kidId: KID, subjectId: 'fr' })).items.length, 1);
});
