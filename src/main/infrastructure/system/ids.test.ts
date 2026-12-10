import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newId } from './ids.ts';

test('new ids are unique even in the same millisecond', () => {
  const ids = new Set(Array.from({ length: 1000 }, () => newId('g')));
  assert.equal(ids.size, 1000);
  assert.match([...ids][0], /^g-[a-z0-9-]+$/);
});
