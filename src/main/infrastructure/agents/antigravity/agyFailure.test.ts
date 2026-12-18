import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agyFailure, limitReached, redact } from './agyFailure.ts';

test('the login messages of agy 1.6.0 are notLoggedIn', () => {
  for (const message of ['authentication failed or timed out', "authentication required. Run 'antigravity' to log in"])
    assert.equal(agyFailure({ message }), 'notLoggedIn');
});

test('another message is failed', () => {
  assert.equal(agyFailure({ message: 'interrupted' }), 'failed');
});

test('a used-up quota is recognised', () => {
  assert.ok(limitReached('code 429: RESOURCE_EXHAUSTED'));
  assert.ok(!limitReached('interrupted'));
  for (const message of ['individual quota reached', 'third-party quota reached', 'code 429: RESOURCE_EXHAUSTED'])
    assert.equal(agyFailure({ message }), 'exhausted', message);
});

test('addresses and accounts are taken out of a message', () => {
  assert.equal(redact('open https://example.org/auth?code=1 as kim@example.org now'), 'open <url> as <email> now');
});
