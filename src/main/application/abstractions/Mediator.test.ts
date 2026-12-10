import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KidError } from '../../domain/KidError.ts';
import { FALLBACK, messageFor } from './Mediator.ts';

test("a failed request shows a KidError's message and FALLBACK for other errors", () => {
  assert.equal(messageFor(new KidError('Wähle ein Datum in der Zukunft.')), 'Wähle ein Datum in der Zukunft.');
  assert.equal(messageFor(new Error('boom')), FALLBACK);
  assert.equal(messageFor({ forKid: true, message: 'not an error' }), FALLBACK);
});
