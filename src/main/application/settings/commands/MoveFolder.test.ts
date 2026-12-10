// MoveFolder.test.ts – Moving the data folder through the real behaviors.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appMediator } from '../../../../../test/fakes/app.ts';
import { MoveFolderCommand } from './MoveFolder.ts';

test('the data folder does not move while Claude works or when IBIS_HOME fixes it, and stops Ibis when it moves', async () => {
  const w = appMediator();
  w.actor.parentsOpen = true;
  w.state.busy = 1;
  await assert.rejects(w.mediator.send(MoveFolderCommand, { folder: '/new', how: 'copy' }), {
    message: /Claude arbeitet gerade/,
  });
  assert.equal(w.folder.moving, false);
  w.state.busy = 0;
  await w.mediator.send(MoveFolderCommand, { folder: '/new', how: 'something' });
  assert.deepEqual(w.stopped, ['*']);
  assert.equal(w.folder.moving, true);
  const other = appMediator();
  other.actor.parentsOpen = true;
  other.folder.fixed = true;
  await assert.rejects(other.mediator.send(MoveFolderCommand, { folder: '/new', how: 'copy' }), {
    message: 'Der Datenordner ist mit IBIS_HOME fest eingestellt.',
  });
});
