// DataFolderBehavior.test.ts – A missing or moving data folder blocks requests (ADR-002).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { KidError } from '../../domain/KidError.ts';
import { defineCommand, defineQuery } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { DataFolderBehavior, FOLDER_MISSING, FOLDER_MOVING } from './DataFolderBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const Look = defineQuery<string>()('Look', z.object({ kidId }));

const Settings = defineCommand()('Settings', z.object({}), { folder: 'none' });

const done = async (input: unknown) => input;

test('DataFolder: a missing folder blocks everything, a move blocks only changes', async () => {
  const folder = { missing: true, moving: false };
  const behavior = new DataFolderBehavior(folder);
  await assert.rejects(behavior.handle(Look, {}, done), (e) => e instanceof KidError && e.message === FOLDER_MISSING);
  await assert.rejects(behavior.handle(Change, {}, done), new RegExp(FOLDER_MISSING));
  folder.missing = false;
  folder.moving = true;
  await assert.rejects(behavior.handle(Change, {}, done), (e) => e instanceof KidError && e.message === FOLDER_MOVING);
  assert.equal(await behavior.handle(Look, 'read', done), 'read');
  folder.moving = false;
  assert.equal(await behavior.handle(Change, 'write', done), 'write');
});

test('DataFolder: a request that does not touch the folder runs while it is missing or moving', async () => {
  const folder = { missing: true, moving: false };
  const behavior = new DataFolderBehavior(folder);
  assert.equal(await behavior.handle(Settings, 'missing', done), 'missing');
  folder.missing = false;
  folder.moving = true;
  assert.equal(await behavior.handle(Settings, 'moving', done), 'moving');
});
