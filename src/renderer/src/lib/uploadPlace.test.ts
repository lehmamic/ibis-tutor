import assert from 'node:assert/strict';
import { test } from 'node:test';

test('material uploaded from a page goes only to a subject and topic that are still there', async () => {
  const { uploadPlace } = await import('./uploadPlace.ts');
  const subjects = [{ id: 'ma', name: 'Mathe', color: '', book: '', level: 1, stumblingBlocks: [], material: 0 }];
  const topics = [
    { id: 'tp-1', subject: 'ma', name: 'Brüche', status: 'active' as const, created: '' },
    { id: 'tp-old', subject: 'ma', name: 'Alt', status: 'active' as const, created: '', mergedInto: 'tp-1' },
    { id: 'tp-fr', subject: 'fr', name: 'Unité 2', status: 'active' as const, created: '' },
  ];
  const liveId: Record<string, string> = { 'tp-1': 'tp-1', 'tp-old': 'tp-1', 'tp-fr': 'tp-fr' };
  const topicOf = (id: string | undefined) => topics.find((t) => id !== undefined && t.id === liveId[id]);
  assert.deepEqual(uploadPlace(subjects, topicOf, 'ma', 'tp-old')?.context, { subjectId: 'ma', topicId: 'tp-1' });
  assert.deepEqual(uploadPlace(subjects, topicOf, 'ma', 'tp-gone')?.context, { subjectId: 'ma' });
  assert.deepEqual(uploadPlace(subjects, topicOf, 'ma', 'tp-fr')?.context, { subjectId: 'ma' });
  assert.equal(uploadPlace(subjects, topicOf, 'gone', 'tp-1'), null);
  assert.equal(uploadPlace(subjects, topicOf, undefined), null);
});
