import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listeningWorld } from '../../../../../test/fakes/listening.ts';
import { NO_PLAYS_LEFT, NOTHING_TO_HEAR, Practice } from '../../../domain/practice/Practice.ts';
import { NO_PRACTICE } from '../submitAnswer.ts';
import { ListenCommand } from './Listen.ts';

const KID = 'kim';

test('the window gets the text to play it, and only then', async () => {
  const w = listeningWorld();
  const view = await w.startByEar();
  assert.ok(view?.task?.listen);
  assert.equal(view.task.listen.transcript, undefined);
  const heard = await w.send(ListenCommand, { kidId: KID });
  assert.equal(heard.lang, 'fr-FR');
  assert.ok(!JSON.stringify(view).includes(heard.lines[0].text));
  assert.equal(heard.playsLeft, undefined);
});

test('in a practice test the fourth play is refused, and a task that is gone is never read aloud', async () => {
  const w = listeningWorld();
  const p = Practice.withIbis(KID, {
    mode: 'test',
    subjectId: 'fr',
    topicIds: [],
    startedAt: '2026-12-07T10:00:00.000Z',
  });
  const { shownId } = p.put(w.dictation());
  w.practices.saveAsIs(p);
  const listen = (id = shownId) => w.send(ListenCommand, { kidId: KID, kind: 'ibis', shownId: id });
  await assert.rejects(listen('s9'), { message: NOTHING_TO_HEAR });
  assert.deepEqual([(await listen()).playsLeft, (await listen()).playsLeft, (await listen()).playsLeft], [2, 1, 0]);
  await assert.rejects(listen(), { message: NO_PLAYS_LEFT });
});

test('without a practice there is nothing to hear', async () => {
  await assert.rejects(listeningWorld().send(ListenCommand, { kidId: KID }), { message: NO_PRACTICE });
});
