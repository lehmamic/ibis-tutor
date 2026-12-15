import assert from 'node:assert/strict';
import { test } from 'node:test';

import { find, KID, sourceJob, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { ApproveJobCommand } from '../../jobs/commands/ApproveJob.ts';
import { AddMaterialLinkCommand } from './AddMaterialLink.ts';
import { RecordSourceFindsCommand } from './RecordSourceFinds.ts';
import { RequestSourceSearchCommand } from './RequestSourceSearch.ts';

async function searching(s: ReturnType<typeof sourceWorld>) {
  s.w.actor.actor = 'ibis';
  const jobId = await s.mediator.send(RequestSourceSearchCommand, {
    kidId: KID,
    token: 't1',
    subjectId: 'ma',
    topicId: 'tp-b',
    gap: 'Brüche kürzen',
  });
  s.w.actor.actor = 'app';
  return jobId;
}

const answer = (...urls: string[]) => ({ finds: urls.map((url) => find(url)) });

test('each find becomes a waiting material in the place of the search; the search ends with one event', async () => {
  const s = sourceWorld();
  const jobId = await searching(s);
  const ids = await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer('https://a.example.ch/1', 'https://b.example.ch/2'),
  });
  assert.equal(ids?.length, 2);
  const finds = ids!.map((id) => s.w.jobs.files.get(id)!);
  assert.deepEqual(
    finds.map((j) => [j.kind, j.status, j.subjectId, j.topicId, j.find?.url, j.find?.kidMayOpen]),
    [
      ['source', 'waiting', 'ma', 'tp-b', 'https://a.example.ch/1', false],
      ['source', 'waiting', 'ma', 'tp-b', 'https://b.example.ch/2', false],
    ],
  );
  assert.deepEqual(
    s.w.content.materials.files.filter((m) => m.source === 'web').map((m) => [m.jobId, m.files]),
    ids!.map((id) => [id, []]),
  );
  const search = s.w.jobs.files.get(jobId)!;
  assert.deepEqual([search.status, search.found], ['approved', 2]);
  const found = s.raised().find((e) => e.type === 'SourcesFound');
  assert.deepEqual(found, { type: 'SourcesFound', jobId, subject: 'ma', topicId: 'tp-b', count: 2, byParents: false });
});

test('a rejected, a known or a doubled address is never brought again, and three finds at most', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-1', { status: 'approved', find: find('https://known.example.ch/') }));
  s.w.sourceNotes.files.set(KID, { purposes: {}, gaps: [], contacts: [], rejected: ['https://bad.example.ch/x'] });
  const jobId = await searching(s);
  const ids = await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer(
      'https://bad.example.ch/x#part',
      'https://known.example.ch',
      'https://new.example.ch/1',
      'https://new.example.ch/1?utm_source=ad',
      'https://new.example.ch/2',
      'https://new.example.ch/3',
      'https://new.example.ch/4',
    ),
  });
  assert.deepEqual(
    ids!.map((id) => s.w.jobs.files.get(id)!.find?.url),
    ['https://new.example.ch/1', 'https://new.example.ch/2', 'https://new.example.ch/3'],
  );
});

test('a page the parents added gives at most that page, even when they said no to it before', async () => {
  const s = sourceWorld();
  s.w.sourceNotes.files.set(KID, { purposes: {}, gaps: [], contacts: [], rejected: ['https://page.example.ch/x'] });
  s.w.actor.parentsOpen = true;
  await s.mediator.send(AddMaterialLinkCommand, { kidId: KID, subjectId: 'ma', url: 'https://page.example.ch/x' });
  const [jobId] = [...s.w.jobs.files.keys()];
  s.w.actor.actor = 'app';
  const ids = await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer('https://other.example.ch/', 'https://page.example.ch/x'),
  });
  assert.deepEqual(
    ids!.map((id) => s.w.jobs.files.get(id)!.find?.url),
    ['https://page.example.ch/x'],
  );
  assert.equal(
    (s.raised().find((e) => e.type === 'SourcesFound') as { byParents?: boolean } | undefined)?.byParents,
    true,
  );
});

test('a page the parents added is found even behind three other pages in the answer', async () => {
  const s = sourceWorld();
  s.w.actor.parentsOpen = true;
  await s.mediator.send(AddMaterialLinkCommand, { kidId: KID, subjectId: 'ma', url: 'https://page.example.ch/x' });
  const [jobId] = [...s.w.jobs.files.keys()];
  s.w.actor.actor = 'app';
  const ids = await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer(
      'https://one.example.ch/',
      'https://two.example.ch/',
      'https://three.example.ch/',
      'https://page.example.ch/x',
    ),
  });
  assert.deepEqual(
    ids!.map((id) => [s.w.jobs.files.get(id)!.find?.url, s.w.jobs.files.get(id)!.status]),
    [['https://page.example.ch/x', 'waiting']],
  );
});

test('nothing usable: the search ends with no finds; a finished search records nothing', async () => {
  const s = sourceWorld();
  const jobId = await searching(s);
  const junk = { finds: [{ url: 'http://x.ch' }, 'text', { ...find('https://x.example.ch'), summary: '' }] };
  assert.deepEqual(await s.mediator.send(RecordSourceFindsCommand, { kidId: KID, jobId, answer: junk }), []);
  assert.equal(s.w.jobs.files.get(jobId)!.found, 0);
  assert.equal(
    await s.mediator.send(RecordSourceFindsCommand, { kidId: KID, jobId, answer: answer('https://y.ch/') }),
    null,
  );
});

test('a find waits for the parents with kids; the adults profile takes it over like other material', async () => {
  const s = sourceWorld();
  const jobId = await searching(s);
  const [id] = (await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer('https://a.ch/1'),
  }))!;
  assert.equal(await s.mediator.send(ApproveJobCommand, { kidId: KID, jobId: id }), false);
  s.w.mode.adults = true;
  s.w.mode.adultProfile = KID;
  assert.equal(await s.mediator.send(ApproveJobCommand, { kidId: KID, jobId: id }), true);
  assert.equal(s.w.jobs.files.get(id)!.status, 'approved');
  assert.equal((s.raised().find((e) => e.type === 'SourceApproved') as { by?: string } | undefined)?.by, 'learner');
});

test('a page the parents added comes back even when an earlier find of it was rejected', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-0', { status: 'rejected', find: find('https://page.example.ch/x') }));
  s.w.actor.parentsOpen = true;
  await s.mediator.send(AddMaterialLinkCommand, { kidId: KID, subjectId: 'ma', url: 'https://page.example.ch/x' });
  const jobId = [...s.w.jobs.files.keys()].find((id) => id !== 'job-0')!;
  s.w.actor.actor = 'app';
  const ids = await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: answer('https://page.example.ch/x'),
  });
  assert.equal(ids?.length, 1);
  assert.equal(s.w.jobs.files.get(ids![0])!.status, 'waiting');
});

test('a find keeps the page title for the parents; the job title says only where it belongs', async () => {
  const s = sourceWorld();
  const jobId = await searching(s);
  const [id] = (await s.mediator.send(RecordSourceFindsCommand, {
    kidId: KID,
    jobId,
    answer: { finds: [find('https://a.example.ch/1', { title: 'Seitentitel vom Netz' })] },
  }))!;
  const job = s.w.jobs.files.get(id)!;
  assert.deepEqual([job.title, job.find?.title], ['Quelle zu Brüche', 'Seitentitel vom Netz']);
});
