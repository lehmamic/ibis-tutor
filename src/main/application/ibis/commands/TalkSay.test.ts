import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld, KID } from '../../../../../test/fakes/ibis.ts';
import { TalkSayCommand } from './TalkSay.ts';

test('an Ibis tool reaches only the conversation of its own token and kid', async () => {
  const w = ibisWorld();
  assert.equal(await w.tool(TalkSayCommand, { text: 'Hallo' }), 'Shown.');
  assert.deepEqual(w.talk.said, [{ text: 'Hallo' }]);
  await assert.rejects(
    w.as('ibis').send(TalkSayCommand, { kidId: 'lea', token: w.talk.token, args: { text: 'Hallo' } }),
    { message: 'This conversation has ended.' },
  );
  await assert.rejects(w.as('ibis').send(TalkSayCommand, { kidId: KID, token: 'nope', args: { text: 'Hallo' } }), {
    message: 'This conversation has ended.',
  });
});

test('say offers at most four buttons and waits while the kid practises', async () => {
  const w = ibisWorld();
  await w.tool(TalkSayCommand, { text: 'Zusammen planen?', options: ['Ja', 'Nein'] });
  assert.deepEqual(w.talk.said.at(-1)?.options, ['Ja', 'Nein']);
  await assert.rejects(
    w.tool(TalkSayCommand, { text: 'x', options: ['1', '2', '3', '4', '5'] }),
    /options: at most 4 items/,
  );
  await w.tool(TalkSayCommand, { text: ' ' + 'a'.repeat(600), options: [' Ja ', '', 'b'.repeat(50)] });
  assert.deepEqual(w.talk.said.at(-1), { text: 'a'.repeat(500), options: ['Ja', 'b'.repeat(40)] });
  await assert.rejects(w.tool(TalkSayCommand, { text: '  ' }), /text: must not be empty/);
  await w.start();
  await assert.rejects(w.tool(TalkSayCommand, { text: 'Hallo' }, w.talk), /practising/);
});
