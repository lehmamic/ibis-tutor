import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { TopicProps } from '../topics/types.ts';
import { approvedSources, computedGaps } from './sources.ts';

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
