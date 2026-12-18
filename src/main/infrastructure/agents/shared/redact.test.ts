import assert from 'node:assert/strict';
import { test } from 'node:test';

import { redact } from './redact.ts';

test('addresses and accounts are taken out of a message', () => {
  assert.equal(redact('open https://example.org/auth?code=1 as kim@example.org now'), 'open <url> as <email> now');
});
