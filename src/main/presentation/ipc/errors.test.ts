// errors.test.ts – The window shows a KidError's message and FALLBACK for every other error.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FALLBACK as DOMAIN_FALLBACK, KidError, messageFor } from '../../domain/KidError.ts';
import { FALLBACK, forKid } from './errors.ts';

test("the window shows a domain KidError's message and FALLBACK for other errors", () => {
  assert.equal(FALLBACK, DOMAIN_FALLBACK);
  assert.equal(forKid(new KidError('Wähle ein Datum in der Zukunft.')), 'Wähle ein Datum in der Zukunft.');
  assert.equal(forKid(new Error('boom')), FALLBACK);
  assert.equal(forKid({ forKid: true, message: 'not an error' }), FALLBACK);
  assert.equal(messageFor(new KidError('Kind nicht gefunden')), 'Kind nicht gefunden');
  assert.equal(messageFor(new Error('boom')), FALLBACK);
});
