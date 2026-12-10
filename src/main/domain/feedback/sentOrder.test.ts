import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newestSentFirst } from './sentOrder.ts';
import type { FeedbackRecord } from './types.ts';

const record = (id: string, createdAt: string, sentAt?: string): FeedbackRecord => ({
  id,
  status: 'sent',
  createdAt,
  ...(sentAt ? { sentAt } : {}),
  text: { kind: 'idea', title: 't', description: '', steps: '', actual: '', expected: '' },
  choices: { screenshot: false, log: false, details: [] },
  details: [],
});

test('sent feedback is ordered by the time it was sent, and by its creation when that is missing', () => {
  const late = record('late', '2026-12-01T08:00:00.000Z', '2026-12-09T08:00:00.000Z');
  const old = record('old', '2026-12-05T08:00:00.000Z');
  const recent = record('recent', '2026-12-06T08:00:00.000Z', '2026-12-07T08:00:00.000Z');
  assert.deepEqual(
    [old, recent, late].sort(newestSentFirst).map((r) => r.id),
    ['late', 'recent', 'old'],
  );
});
