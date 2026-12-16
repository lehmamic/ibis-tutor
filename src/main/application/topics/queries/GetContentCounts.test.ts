import assert from 'node:assert/strict';
import { test } from 'node:test';

import { InMemoryContentRepository } from '../../../../../test/fakes/content.ts';
import type { Task, Word } from '../../../../shared/views/content.ts';
import { GetContentCountsQueryHandler } from './GetContentCounts.ts';

test('the content counts the tasks and words the app uses, in total and per subject', async () => {
  const content = new InMemoryContentRepository();
  content.tasks = [
    { id: 't-1', subject: 'fr' },
    { id: 't-2', subject: 'ma' },
    { id: 't-3', subject: 'ma' },
  ] as Task[];
  content.words = [{ id: 'w-1', subject: 'fr', question: 'die Mutter', answer: 'la mère' }] as Word[];
  const counts = await new GetContentCountsQueryHandler({ content }).handle({ kidId: 'kim' });
  assert.deepEqual(counts, {
    tasks: 3,
    words: 1,
    bySubject: { fr: { tasks: 1, words: 1 }, ma: { tasks: 2, words: 0 } },
  });
});

test('a kid without content has no counts', async () => {
  const counts = await new GetContentCountsQueryHandler({ content: new InMemoryContentRepository() }).handle({
    kidId: 'kim',
  });
  assert.deepEqual(counts, { tasks: 0, words: 0, bySubject: {} });
});
