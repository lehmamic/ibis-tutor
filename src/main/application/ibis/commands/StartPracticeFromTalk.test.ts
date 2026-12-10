import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { StartPracticeFromTalkCommand } from './StartPracticeFromTalk.ts';

test('Ibis starts a practice from the talk, but not from a talk that is ending', async () => {
  const w = ibisWorld();
  assert.match(await w.tool(StartPracticeFromTalkCommand, { subjectId: 'fr' }, w.talk), /Practice started/);
  assert.ok(w.host.practice());
  w.talk.current = false;
  await assert.rejects(
    w.tool(StartPracticeFromTalkCommand, { subjectId: 'fr' }, w.talk),
    /This conversation has ended/,
  );
});
