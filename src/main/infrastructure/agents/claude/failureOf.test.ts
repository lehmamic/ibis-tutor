import assert from 'node:assert/strict';
import { test } from 'node:test';

import { failureOf } from './failureOf.ts';

test('a missing claude program is notFound', () => {
  assert.equal(failureOf({ spawnError: { code: 'ENOENT' } }), 'notFound');
  assert.equal(failureOf({ spawnError: true }), 'notFound');
});

test('another start error is failed', () => {
  assert.equal(failureOf({ spawnError: { code: 'EACCES' } }), 'failed');
});

test('login messages are notLoggedIn', () => {
  assert.equal(failureOf({ message: 'Not logged in · Please run /login' }), 'notLoggedIn');
  assert.equal(failureOf({ message: 'Invalid API key · Fix external API key' }), 'notLoggedIn');
  assert.equal(failureOf({ message: 'OAuth token has expired' }), 'notLoggedIn');
});

test('a message that only mentions authentication is not a login problem', () => {
  assert.equal(failureOf({ message: 'Proxy authentication required by the corporate network' }), 'failed');
  assert.equal(failureOf({ message: 'see https://example.org/login for status' }), 'failed');
});

test('our own timer and our own cancel win over any message', () => {
  assert.equal(failureOf({ timedOut: true, message: 'Not logged in' }), 'timeout');
  assert.equal(failureOf({ cancelled: true, timedOut: true }), 'cancelled');
});

test('any other message is failed', () => {
  assert.equal(failureOf({ message: 'Overloaded' }), 'failed');
  assert.equal(failureOf({}), 'failed');
});
