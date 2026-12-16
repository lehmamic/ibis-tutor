import assert from 'node:assert/strict';
import { test } from 'node:test';

import { find, sourceJob } from '../../../../test/fakes/sources.ts';
import { findFor, jobForViewer } from './findView.ts';

const KID = { parents: false };
const PARENTS = { parents: true };

test('before the approval the kid sees nothing of a find; the parents see all of it', () => {
  const waiting = sourceJob('job-1');
  assert.equal(findFor(waiting, KID), undefined);
  assert.deepEqual(findFor(waiting, PARENTS), waiting.find);
  const shown = jobForViewer(waiting, KID);
  assert.ok(!('find' in shown));
  assert.ok(!JSON.stringify(shown).includes('https://'));
});

test('after the approval the kid sees the summary, and the address only when the parents allowed it', () => {
  const closed = findFor(sourceJob('job-1', { status: 'approved' }), KID);
  assert.equal(closed?.url, undefined);
  assert.equal(closed?.summary, 'Erklärt Brüche mit Kreisen und Streifen.');
  const open = sourceJob('job-2', { status: 'approved', find: find('https://example.ch/x', { kidMayOpen: true }) });
  assert.equal(findFor(open, KID)?.url, 'https://example.ch/x');
  assert.equal(findFor(sourceJob('job-3', { status: 'rejected' }), KID), undefined);
});

test('the page the parents suggested stays hidden from the kid in the search job too', () => {
  const search = sourceJob('job-4', {
    kind: 'source-search',
    status: 'running',
    find: undefined,
    search: { gap: 'Seite der Eltern', url: 'https://example.ch/eltern' },
  });
  assert.deepEqual(jobForViewer(search, KID).search, { gap: 'Seite der Eltern' });
  assert.deepEqual(jobForViewer(search, PARENTS).search, search.search);
});

test('the kid never gets the draft of a lesson job, the parents do', () => {
  const draft = { title: 'Die Familie', blocks: [], missing: [], dropped: 0 } as never;
  const job = sourceJob('job-5', {
    kind: 'lesson',
    status: 'approved',
    find: undefined,
    lesson: { request: { objective: 'Ziel', reason: 'neu' }, draft, lessonId: 'l-1' },
  });
  assert.deepEqual(jobForViewer(job, KID).lesson, { request: { objective: 'Ziel', reason: 'neu' }, lessonId: 'l-1' });
  assert.equal(jobForViewer(job, PARENTS).lesson?.draft, draft);
});

test('the kid never gets the draft of a sheet job, the parents do', () => {
  const draft = { title: 'Die Familie', blocks: [], missing: [], dropped: 0 } as never;
  const reference = { request: { reason: 'neu' }, lessonIds: [], draft };
  const job = sourceJob('job-6', { kind: 'reference', status: 'waiting', find: undefined, reference });
  assert.deepEqual(jobForViewer(job, KID).reference, { request: { reason: 'neu' }, lessonIds: [] });
  assert.equal(jobForViewer(job, PARENTS).reference?.draft, draft);
});
