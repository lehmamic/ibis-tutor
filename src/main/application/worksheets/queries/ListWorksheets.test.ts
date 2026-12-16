import assert from 'node:assert/strict';
import { test } from 'node:test';

import { InMemoryContentRepository } from '../../../../../test/fakes/content.ts';
import { goalDeps } from '../../../../../test/fakes/goals.ts';
import { topic } from '../../../../../test/fakes/topics.ts';
import { InMemoryWorksheetRepository, sheetTask } from '../../../../../test/fakes/worksheets.ts';
import type { WorksheetRecord } from '../../../domain/worksheets/types.ts';
import { ListWorksheetsQueryHandler } from './ListWorksheets.ts';

const sheet = (id: string, taskIds: number[]): WorksheetRecord => ({
  id,
  code: id.toUpperCase(),
  subject: 'fr',
  title: id,
  test: false,
  topicId: 'tp-a',
  tasks: taskIds.map((i) => sheetTask(i)),
  created: '2026-12-07T10:00:00.000Z',
  status: 'created',
});

test('a listed sheet belongs to the topic its tasks have now, also after its material moved', async () => {
  const { topics } = goalDeps();
  topics.topics.push(topic('tp-a'), topic('tp-b'));
  const worksheets = new InMemoryWorksheetRepository();
  worksheets.files.set('ws-a', sheet('ws-a', [1, 2, 3, 4]));
  worksheets.files.set('ws-moved', sheet('ws-moved', [5, 6, 7, 8]));
  worksheets.files.set('ws-mixed', sheet('ws-mixed', [1, 5, 2, 6]));
  const content = new InMemoryContentRepository();
  content.tasks = [1, 2, 3, 4]
    .map((i) => sheetTask(i))
    .concat([5, 6, 7, 8].map((i) => sheetTask(i, { topicId: 'tp-b' })));
  const list = await new ListWorksheetsQueryHandler({ worksheets, topics, content }).handle({ kidId: 'kim' });
  const current = Object.fromEntries(list.map((s) => [s.id, s.currentTopicId]));
  assert.deepEqual(current, { 'ws-a': 'tp-a', 'ws-moved': 'tp-b', 'ws-mixed': undefined });
  assert.equal(list.find((s) => s.id === 'ws-moved')?.topicId, 'tp-a', 'the printed topic stays');
});

test('a listed sheet says whether it is open and, once checked, its score', async () => {
  const { topics } = goalDeps();
  topics.topics.push(topic('tp-a'));
  const worksheets = new InMemoryWorksheetRepository();
  worksheets.files.set('ws-open', sheet('ws-open', [1, 2, 3, 4]));
  worksheets.files.set('ws-done', {
    ...sheet('ws-done', [1, 2, 3, 4]),
    status: 'checked',
    check: [
      { n: 1, read: 'a', correct: true },
      { n: 2, read: 'b', correct: false },
      { n: 3, read: 'c', correct: null },
      { n: 4, read: 'd', correct: true },
    ],
  });
  const content = new InMemoryContentRepository();
  const list = await new ListWorksheetsQueryHandler({ worksheets, topics, content }).handle({ kidId: 'kim' });
  const open = list.find((s) => s.id === 'ws-open')!;
  const done = list.find((s) => s.id === 'ws-done')!;
  assert.deepEqual([open.open, open.score], [true, undefined]);
  assert.deepEqual([done.open, done.score], [false, { right: 2, total: 3, unsure: 1 }]);
});

test('a sheet without a goal and without a current topic is free', async () => {
  const { topics } = goalDeps();
  topics.topics.push(topic('tp-a'));
  const worksheets = new InMemoryWorksheetRepository();
  worksheets.files.set('ws-topic', sheet('ws-topic', [1, 2]));
  worksheets.files.set('ws-free', { ...sheet('ws-free', [5, 6]), topicId: undefined });
  worksheets.files.set('ws-goal', { ...sheet('ws-goal', [5, 6]), topicId: undefined, goalId: 'g-1' });
  const content = new InMemoryContentRepository();
  content.tasks = [1, 2].map((i) => sheetTask(i)).concat([5, 6].map((i) => sheetTask(i, { topicId: undefined })));
  const list = await new ListWorksheetsQueryHandler({ worksheets, topics, content }).handle({ kidId: 'kim' });
  assert.deepEqual(Object.fromEntries(list.map((s) => [s.id, s.free])), {
    'ws-topic': false,
    'ws-free': true,
    'ws-goal': false,
  });
});
