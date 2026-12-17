import assert from 'node:assert/strict';
import { test } from 'node:test';

import { claudeWording } from './claudeWording.ts';

test('Claude names a skill of the store by its folder name, without a plugin prefix', () => {
  assert.equal(claudeWording.skill('material'), 'material');
});
