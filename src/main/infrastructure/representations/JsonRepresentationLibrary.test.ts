import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { Proposal } from '../../domain/representations/RepresentationLibrary.ts';
import { JsonRepresentationLibrary } from './JsonRepresentationLibrary.ts';

const proposal = (jobId: string, name: string, original?: Uint8Array): Proposal => ({
  meta: { name, description: '', keywords: [name] },
  template: { name, size: [100, 40], alt: name, params: {}, draw: [{ type: 'line', from: [0, 0], to: [1, 1] }] },
  origin: { kidId: 'kim', jobId },
  ...(original ? { original: { name: 'x.png', bytes: original } } : {}),
  created: '2026-12-15',
});

const folder = () => fs.mkdtemp(path.join(os.tmpdir(), 'ibis-library-'));

test('two kids commit to the shared library at once and both changes land, with the crop of a version', async () => {
  const dir = await folder();
  const repo = new JsonRepresentationLibrary(() => dir);
  repo.begin('kim');
  repo.begin('lea');
  (await repo.load('kim')).propose(proposal('job-1', 'Bruch', new Uint8Array([7, 8])), () => 'rt-a');
  (await repo.load('lea')).propose(proposal('job-2', 'Gitter'), () => 'rt-b');
  await Promise.all([repo.commit('kim'), repo.commit('lea')]);
  repo.end('kim');
  repo.end('lea');
  const saved = await repo.read();
  assert.deepEqual(saved.entries.map((e) => e.id).sort(), ['rt-a', 'rt-b']);
  assert.equal(await repo.original({ id: 'rt-a', version: 1 }), 'data:image/png;base64,Bwg=');
  assert.equal(await repo.original({ id: 'rt-b', version: 1 }), null);
  assert.equal(await repo.original({ id: '../x', version: 1 }), null);
  await assert.rejects(repo.load('kim'), /inside a command/);
  await fs.rm(dir, { recursive: true, force: true });
});

test('a missing, broken or half broken file reads as a library with only its good entries', async () => {
  const dir = await folder();
  const repo = new JsonRepresentationLibrary(() => dir);
  assert.deepEqual((await repo.read()).entries, []);
  await fs.writeFile(path.join(dir, 'library.json'), '{ not json');
  assert.deepEqual((await repo.read()).entries, []);
  await fs.writeFile(
    path.join(dir, 'library.json'),
    JSON.stringify({ templates: [{ id: 'rt-1', name: 'A', keywords: [], versions: [] }, { id: 'BAD ID' }, 'x'] }),
  );
  assert.deepEqual(
    (await repo.read()).entries.map((e) => [e.id, e.description]),
    [['rt-1', '']],
  );
  await fs.rm(dir, { recursive: true, force: true });
});
