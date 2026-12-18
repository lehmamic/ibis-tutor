import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isOlderThan } from './agentVersion.ts';

test('versions are compared number by number', () => {
  assert.equal(isOlderThan('1.5.27', '1.5.28'), true);
  assert.equal(isOlderThan('1.5.28', '1.5.28'), false);
  assert.equal(isOlderThan('1.10.0', '1.9.9'), false);
  assert.equal(isOlderThan('2.0.0', '1.9.9'), false);
  assert.equal(isOlderThan('1.9.9-beta.1', '2.0.0'), true);
});

test('an unreadable version is never too old', () => {
  for (const version of [undefined, '', 'nightly', '1.5']) assert.equal(isOlderThan(version, '1.5.28'), false);
});
