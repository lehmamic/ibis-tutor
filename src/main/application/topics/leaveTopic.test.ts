import assert from 'node:assert/strict';
import { test } from 'node:test';

import { InMemoryJobRepository } from '../../../../test/fakes/content.ts';
import { waitingJob } from '../../../../test/fakes/practice.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import { ContentBook } from '../../domain/content/ContentBook.ts';
import type { GoalBook } from '../../domain/goals/GoalBook.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { TopicBook } from '../../domain/topics/TopicBook.ts';
import type { WorksheetRecord } from '../../domain/worksheets/types.ts';
import { leaveTopic, type TopicUse } from './leaveTopic.ts';

const KID = 'kim';
const MADE = 'tp-made';

function world() {
  const book = TopicBook.restore(KID, [topic(MADE, 'fr', { fromMaterial: true })]);
  const jobs = new InMemoryJobRepository();
  jobs.begin(KID);
  const state = { practising: [] as string[], practiceDone: false, sheets: [] as WorksheetRecord[] };
  const use: TopicUse = {
    content: { load: async () => ContentBook.restore(KID, { words: [], tasks: [] }) } as unknown as TopicUse['content'],
    jobs,
    worksheets: { listOpen: async () => state.sheets },
    practices: {
      peek: async (_kidId, kind) =>
        kind === 'alone' && state.practising.length
          ? ({ isDone: state.practiceDone, info: { topicIds: state.practising } } as unknown as Practice)
          : null,
    },
  };
  const goals = async () => ({ choosesTopic: () => false }) as unknown as GoalBook;
  const leave = () => leaveTopic(use, book, goals, MADE);
  return { book, jobs, state, leave };
}

test('a topic made for material is removed once nothing uses it any more', async () => {
  assert.equal(await world().leave(), 'removed');
});

test('an open practice, a waiting job or a sheet keep the topic', async () => {
  const practising = world();
  practising.state.practising = [MADE];
  assert.equal(await practising.leave(), 'stays');

  const waiting = world();
  waiting.jobs.files.set('job-1', waitingJob('job-1', { topicId: MADE }));
  assert.equal(await waiting.leave(), 'stays');

  const sheet = world();
  sheet.state.sheets = [{ id: 'ws-1', topicId: MADE, tasks: [] } as unknown as WorksheetRecord];
  assert.equal(await sheet.leave(), 'stays');
});

test('a practice this command already finished no longer keeps the topic', async () => {
  const finished = world();
  finished.state.practising = [MADE];
  finished.state.practiceDone = true;
  assert.equal(await finished.leave(), 'removed');
});

test('a job rejected or moved in the same command counts with its new state, not with its file', async () => {
  const rejected = world();
  rejected.jobs.files.set('job-1', waitingJob('job-1', { topicId: MADE }));
  (await rejected.jobs.load(KID, 'job-1'))!.reject();
  assert.equal(await rejected.leave(), 'removed');

  const moved = world();
  moved.jobs.files.set('job-1', waitingJob('job-1', { topicId: MADE }));
  (await moved.jobs.load(KID, 'job-1'))!.settleTopic('tp-other');
  assert.equal(await moved.leave(), 'removed');
});

test('a job added in the same command keeps the topic before it is saved', async () => {
  const w = world();
  const { MaterialJob } = await import('../../domain/material/MaterialJob.ts');
  w.jobs.add(MaterialJob.restore(KID, waitingJob('job-2', { topicId: MADE })));
  assert.equal(await w.leave(), 'stays');
});
