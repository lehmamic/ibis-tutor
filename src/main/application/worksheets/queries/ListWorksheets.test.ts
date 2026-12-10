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
