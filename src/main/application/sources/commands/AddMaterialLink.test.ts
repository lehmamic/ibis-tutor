import assert from 'node:assert/strict';
import { test } from 'node:test';

import { KID, sourceWorld } from '../../../../../test/fakes/sources.ts';
import { PARENTS_NEEDED } from '../../behaviors/AuthorizationBehavior.ts';
import { AddMaterialLinkCommand, LINK_GAP, NOT_A_PAGE } from './AddMaterialLink.ts';

const link = { kidId: KID, subjectId: 'ma', topicId: 'tp-b', url: 'https://example.ch/brueche?utm_source=x#top' };

test('the parents add a page: it goes the same way as a find, as a search for only this address', async () => {
  const s = sourceWorld();
  s.w.actor.parentsOpen = true;
  await s.mediator.send(AddMaterialLinkCommand, link);
  const [job] = [...s.w.jobs.files.values()];
  assert.equal(job.kind, 'source-search');
  assert.deepEqual(job.search, { gap: LINK_GAP, url: 'https://example.ch/brueche' });
});

test('only the parents add a page, and only an https address', async () => {
  const s = sourceWorld();
  await assert.rejects(s.mediator.send(AddMaterialLinkCommand, link), { message: PARENTS_NEEDED });
  s.w.actor.parentsOpen = true;
  for (const url of ['http://example.ch', 'javascript:alert(1)', 'https://user:pw@example.ch', 'https://127.0.0.1/x'])
    await assert.rejects(s.mediator.send(AddMaterialLinkCommand, { ...link, url }), { message: NOT_A_PAGE });
  assert.equal(s.w.jobs.files.size, 0);
});
