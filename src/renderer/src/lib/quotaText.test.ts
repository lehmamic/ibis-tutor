import assert from 'node:assert/strict';
import { test } from 'node:test';

import { limitText, usageText } from './quotaText.ts';

test('the quota says how much is left and when it starts again', () => {
  const text = usageText({
    known: true,
    buckets: [
      { name: 'Gemini Models', remaining: 0.6197, resetsAt: '2026-12-22T12:18:11Z' },
      { name: '', remaining: 1 },
    ],
  });
  assert.match(text, /^Gemini Models: noch 62 %, neu ab .*22\.12\..* · noch 100 %$/);
  assert.match(usageText({ known: false, buckets: [] }), /kein Kontingent/);
});

test('a limit the agent reported is named, none is no shortage', () => {
  assert.equal(limitText(undefined), 'Kontingent: kein Engpass gemeldet.');
  assert.equal(limitText({ level: 'warning' }), 'Kontingent: fast aufgebraucht.');
  assert.match(limitText({ level: 'exhausted', resetsAt: '2026-12-22T12:18:11Z' }), /aufgebraucht, neu ab .*22\.12\./);
});
