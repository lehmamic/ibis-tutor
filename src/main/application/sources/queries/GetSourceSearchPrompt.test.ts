import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, sourceJob, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { RequestSourceSearchCommand } from '../commands/RequestSourceSearch.ts';
import { GetSourceSearchPromptQuery, sourceSearchOrder } from './GetSourceSearchPrompt.ts';

test('the search learns school facts and addresses to avoid, but nothing about the kid', async () => {
  const s = sourceWorld();
  s.w.actor.actor = 'ibis';
  s.put(sourceJob('job-1', { status: 'approved' }));
  const notes = s.w.sourceNotes;
  notes.files.set(KID, { purposes: {}, gaps: [], contacts: [], rejected: ['https://bad.example.ch/x'] });
  const jobId = await s.mediator.send(RequestSourceSearchCommand, {
    kidId: KID,
    token: 't1',
    subjectId: 'ma',
    topicId: 'tp-b',
    gap: 'Brüche kürzen',
  });
  const prompt = await s.mediator.send(GetSourceSearchPromptQuery, { kidId: KID, jobId });
  assert.deepEqual(prompt, {
    order: sourceSearchOrder,
    subject: 'Mathe',
    topic: 'Brüche',
    grade: '5',
    book: 'Mathematik 5',
    gap: 'Brüche kürzen',
    avoid: ['https://bad.example.ch/x', 'https://example.ch/job-1'],
  });
  const text = JSON.stringify(prompt);
  for (const privateDetail of [KID, 'Kim', 'Pferde', '/kids/']) assert.ok(!text.includes(privateDetail), privateDetail);
});

test('only a search job has a search prompt', async () => {
  const s = sourceWorld();
  s.put(sourceJob('job-1'));
  await assert.rejects(s.mediator.send(GetSourceSearchPromptQuery, { kidId: KID, jobId: 'job-1' }), /gibt es nicht/);
});

test('a search queued before the parents turned the web search off gets no prompt', async () => {
  const s = sourceWorld();
  s.w.actor.actor = 'ibis';
  const jobId = await s.mediator.send(RequestSourceSearchCommand, {
    kidId: KID,
    token: 't1',
    subjectId: 'ma',
    topicId: 'tp-b',
    gap: 'Brüche kürzen',
  });
  s.settings.on = false;
  await assert.rejects(s.mediator.send(GetSourceSearchPromptQuery, { kidId: KID, jobId }), /ausgeschaltet/);
});
