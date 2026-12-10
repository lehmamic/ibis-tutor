// ListKids.test.ts – The kid list through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { FOLDER_MISSING } from '../../behaviors/DataFolderBehavior.ts';
import { UpdateProfileCommand } from '../commands/UpdateProfile.ts';
import { ListKidsQuery } from './ListKids.ts';

test("the kid list leaves the adults' profile out, also while the data folder is missing", async () => {
  const w = appMediator();
  assert.deepEqual(
    (await w.mediator.send(ListKidsQuery, {})).map((k) => k.id),
    ['kim'],
  );
  w.folder.missing = true;
  assert.deepEqual(
    (await w.mediator.send(ListKidsQuery, {})).map((k) => k.id),
    ['kim'],
  );
  await assert.rejects(w.mediator.send(UpdateProfileCommand, { kidId: 'kim', nickname: 'X' }), {
    message: FOLDER_MISSING,
  });
});
