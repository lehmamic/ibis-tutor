import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import { AnswerIbisFormCommand } from './AnswerIbisForm.ts';
import { AskDaysCommand } from './AskDays.ts';

test('the days form runs up to the day before the exam, and only the open days are saved', async () => {
  const w = ibisWorld();
  await assert.rejects(w.tool(AskDaysCommand, { text: '', goalId: 'g-x' }), /Unknown or finished goal/);
  await w.tool(AskDaysCommand, { text: '', goalId: 'g-1' });
  const { form } = w.talk.forms[0];
  assert.equal(form.kind, 'days');
  if (form.kind !== 'days') return;
  assert.equal(form.days.at(-1)?.date, addDays(TODAY, 4));
  const open = form.days.find((d) => !d.free)!.date;
  await w.as('kid').send(AnswerIbisFormCommand, {
    kidId: KID,
    answer: { kind: 'days', days: { [open]: 20, '2030-01-01': 50 } },
  });
  assert.deepEqual(w.settings.dayLimits, { [open]: 20 });
  assert.deepEqual(w.host.answered[0].answered, { [open]: 20 });
  await assert.rejects(
    w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer: { kind: 'days', days: {} } }),
    /No open form/,
  );
});

test('a to that is no date is ignored, so the form runs to the day before the exam', async () => {
  const w = ibisWorld();
  await w.tool(AskDaysCommand, { text: '', goalId: 'g-1', to: 'Freitag' });
  const { text, form } = w.talk.forms[0];
  assert.equal(text, 'Wann hast du Zeit?');
  assert.equal(form.kind === 'days' && form.days.at(-1)?.date, addDays(TODAY, 4));
});

test('a days answer whose save fails leaves the form open and tells Ibis nothing', async () => {
  const w = ibisWorld();
  await w.tool(AskDaysCommand, { text: '', goalId: 'g-1' });
  const { form } = w.talk.forms[0];
  if (form.kind !== 'days') return assert.fail('days form expected');
  const open = form.days.find((d) => !d.free)!.date;
  const answer = { kind: 'days' as const, days: { [open]: 20 } };
  w.commits.failNext = true;
  await assert.rejects(w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer }), /disk full/);
  assert.equal(w.host.answered.length, 0);
  await w.as('kid').send(AnswerIbisFormCommand, { kidId: KID, answer });
  assert.equal(w.host.answered.length, 1);
});
