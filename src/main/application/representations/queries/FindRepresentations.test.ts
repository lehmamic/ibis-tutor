import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NUMBER_LINE } from '../../../../../test/fakes/representations.ts';
import { KID, representationWorld } from '../../../../../test/fakes/representationWorld.ts';
import { FindRepresentationsQuery } from './FindRepresentations.ts';

test('a job finds approved templates by word; a talk token or an ended job finds nothing', async () => {
  const w = representationWorld();
  w.actor.actor = 'ibis';
  w.library.approve('rt-1', 'Zahlenstrahl', NUMBER_LINE, ['Zahlenstrahl', 'Hunderter']);
  const episode = w.sessions.openJob(KID, 'job-1');
  const found = await w.mediator.send(FindRepresentationsQuery, {
    kidId: KID,
    token: episode.token,
    words: ['hunderter'],
  });
  assert.deepEqual(
    found.templates.map((t) => [t.id, t.version]),
    [['rt-1', 1]],
  );
  await assert.rejects(
    w.mediator.send(FindRepresentationsQuery, { kidId: KID, token: 'tkim', words: [] }),
    /ended|live/,
  );
  w.sessions.end(episode.token);
  await assert.rejects(w.mediator.send(FindRepresentationsQuery, { kidId: KID, token: episode.token, words: [] }));
  await assert.rejects(
    w.mediator.send(FindRepresentationsQuery, { kidId: KID, token: 'x', words: Array(11).fill('w') }),
    /at most 10/,
  );
});
