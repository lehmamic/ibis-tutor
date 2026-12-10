import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Session } from '../kids/types.ts';
import { SessionRecord } from './SessionRecord.ts';

const session: Session = {
  subject: 'ma',
  mode: 'worksheet',
  date: '2026-12-07T10:00:00.000Z',
  total: 2,
  correct: 1,
  stars: 10,
  tasks: [],
};
const task = (correct: boolean) => ({ topic: 'Brüche', level: 2, correct, attempts: 1 });

test('a clarified right answer counts as a task, a right one and its stars', () => {
  const record = SessionRecord.restore('a.json', session);
  assert.equal(record.changed, false);
  record.clarify(task(true), 10);
  assert.equal(record.changed, true);
  assert.deepEqual(
    { ...record.toFile(), tasks: record.toFile().tasks.length },
    { ...session, total: 3, correct: 2, stars: 20, tasks: 1 },
  );
});

test('a clarified wrong answer counts only as a task', () => {
  const record = SessionRecord.restore('a.json', session);
  record.clarify(task(false), 10);
  const saved = record.toFile();
  assert.deepEqual([saved.total, saved.correct, saved.stars], [3, 1, 10]);
  assert.equal(session.tasks.length, 0);
});
