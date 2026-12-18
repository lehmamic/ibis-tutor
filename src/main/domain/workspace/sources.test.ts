import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TopicProps } from '../topics/types.ts';
import { approvedSources, computedGaps, openGapCount, openGaps, pendingFinds } from './sources.ts';

const topic = (id: string, extra: Partial<TopicProps> = {}): TopicProps => ({
  id,
  subject: 'fr',
  name: id,
  status: 'active',
  created: '',
  ...extra,
});

test('only approved material is a source, and it follows a merged topic', () => {
  const topics = [topic('tp-a', { mergedInto: 'tp-b' }), topic('tp-b')];
  const files = [
    { id: 'm-1', source: 'text' as const, files: [], jobId: 'j-1', created: '' },
    { id: 'm-2', source: 'text' as const, files: [], jobId: 'j-2', created: '' },
  ];
  const jobs = [
    { id: 'j-1', status: 'approved' as const, subjectId: 'fr', topicId: 'tp-a', title: 'Unité 2' },
    { id: 'j-2', status: 'waiting' as const, subjectId: 'fr', topicId: 'tp-b', title: 'Neu' },
  ];
  assert.deepEqual(approvedSources(files, jobs, topics), [
    { materialId: 'm-1', subject: 'fr', topicId: 'tp-b', title: 'Unité 2' },
  ]);
});

test('an active live topic without a source is a gap; done and merged topics are not', () => {
  const topics = [
    topic('tp-a'),
    topic('tp-b'),
    topic('tp-c', { status: 'done' }),
    topic('tp-d', { mergedInto: 'tp-a' }),
  ];
  const gaps = computedGaps(topics, [{ materialId: 'm-1', subject: 'fr', topicId: 'tp-a', title: '' }]);
  assert.deepEqual(gaps, [{ subject: 'fr', topicId: 'tp-b', topic: 'tp-b' }]);
});

test('a waiting find shows the job title; an approved find carries the title of its page', () => {
  const web = { url: 'https://a.example.ch/', title: 'Seitentitel', sender: 'Verlag', reason: 'r', useFor: 'u' };
  const find = { ...web, summary: 's', quotes: [], kidMayOpen: false };
  const files = [{ id: 'm-1', source: 'web' as const, files: [], jobId: 'j-1', created: '' }];
  const job = { id: 'j-1', kind: 'source' as const, subjectId: 'fr', title: 'Quelle zu Uhrzeit', find };
  const waiting = pendingFinds([{ ...job, status: 'waiting' }], []);
  assert.deepEqual(waiting, [{ subject: 'fr', title: 'Quelle zu Uhrzeit', status: 'waiting' }]);
  const [approved] = approvedSources(files, [{ ...job, status: 'approved' }], []);
  assert.equal(approved.title, 'Seitentitel');
});

test('open gaps of a subject: active topics without a source and reported gaps not closed', () => {
  const topics = [
    topic('tp-a'),
    topic('tp-b', { mergedInto: 'tp-a' }),
    topic('tp-c'),
    topic('tp-d', { subject: 'de' }),
  ];
  const sources = [{ materialId: 'm-1', subject: 'fr', topicId: 'tp-c', title: 'Unité 2' }];
  const gap = (id: string, closed?: string) => ({
    id,
    subject: 'fr',
    text: id,
    by: 'ibis' as const,
    created: '',
    ...(closed ? { closed } : {}),
  });
  const open = openGaps('fr', topics, sources, [gap('g-1'), gap('g-2', '2026-12-01')]);
  assert.deepEqual(
    open.computed.map((g) => g.topicId),
    ['tp-a'],
  );
  assert.deepEqual(
    open.reported.map((g) => g.id),
    ['g-1'],
  );
  assert.equal(openGapCount(open), 2);
});

test('approved homework is no source', () => {
  const files = [{ id: 'm-1', source: 'file' as const, files: ['a.jpg'], jobId: 'j-1', created: '' }];
  const job = { id: 'j-1', status: 'approved' as const, subjectId: 'ma', title: 'Blatt' };
  assert.deepEqual(approvedSources(files, [{ ...job, kind: 'photo-reading' }], []), []);
  assert.equal(approvedSources(files, [{ ...job, kind: 'material' }], []).length, 1);
});
