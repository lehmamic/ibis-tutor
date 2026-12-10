import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AnswerOutcome } from '../../domain/practice/types.ts';
import { answerNote } from './answerNote.ts';

const outcome = (over: Partial<AnswerOutcome>): AnswerOutcome => ({
  shownId: 's1',
  counted: true,
  ok: true,
  attempt: 1,
  tries: 3,
  over: true,
  ...over,
});

test('a right answer with a small form slip tells Ibis it counted and what the kid saw', () => {
  const note = answerNote(
    outcome({ tag: 'Form: Leerschlag', note: 'Achte noch auf die Leerschläge.' }),
    "l' oncle",
    'learn',
  );
  assert.match(note, /right \(small form slip, counted as right: Form: Leerschlag/);
  assert.match(note, /"Richtig! Achte noch auf die Leerschläge\."/);
  assert.match(answerNote(outcome({}), "l'oncle", 'learn'), /→ right$/);
});

test('a strict form mistake reads like any other mistake', () => {
  const note = answerNote(
    outcome({ ok: false, over: false, tag: 'Satzzeichen', hint: 'Fast! Achte auf die Satzzeichen.' }),
    'Bonjour Paul',
    'learn',
  );
  assert.match(note, /wrong \(mistake: Satzzeichen; the app showed: "Fast! Achte auf die Satzzeichen\."\)/);
});
