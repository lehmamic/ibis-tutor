import assert from 'node:assert/strict';
import { test } from 'node:test';

import { withKnownSubject } from './jobSubject.ts';
import type { Job } from './types.ts';

const job = (extra: Partial<Job> = {}): Job =>
  ({
    id: 'job-1',
    kind: 'material',
    status: 'waiting',
    subjectId: 'ma-old',
    subject: 'Mathe',
    topicId: 'tp-1',
    created: '2026-12-01T08:00:00.000Z',
    ...extra,
  }) as Job;

test('an open job of a subject that is gone asks for one again and suggests the old name', () => {
  const open = withKnownSubject(job(), () => false);
  assert.equal(open.subjectId, '');
  assert.equal(open.subject, '');
  assert.equal(open.suggestedSubject, 'Mathe');
  assert.equal(open.topicId, undefined);
});

test('a job keeps its subject while the subject exists, and when it is decided or a worksheet check', () => {
  assert.equal(withKnownSubject(job(), () => true).subjectId, 'ma-old');
  for (const extra of [{ status: 'approved' }, { status: 'rejected' }, { kind: 'worksheet-check' }] as Partial<Job>[])
    assert.equal(withKnownSubject(job(extra), () => false).subjectId, 'ma-old');
});

test('a job without a subject stays as it is', () => {
  const none = job({ subjectId: '', subject: '' });
  assert.equal(
    withKnownSubject(none, () => false),
    none,
  );
});
