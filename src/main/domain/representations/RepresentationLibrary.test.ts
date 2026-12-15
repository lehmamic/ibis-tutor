import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanMeta, type Proposal, RepresentationLibrary } from './RepresentationLibrary.ts';
import type { RepresentationTemplate } from './types.ts';

const template = (name: string): RepresentationTemplate => ({
  name,
  size: [100, 40],
  alt: 'Bild',
  params: {},
  draw: [{ type: 'line', from: [0, 0], to: [10, 0] }],
});

const proposal = (jobId: string, name = 'Zahlenstrahl', over: Partial<Proposal> = {}): Proposal => ({
  meta: { name, description: 'Zahlen auf einer Linie', keywords: ['Zahlenstrahl', 'Hunderter'] },
  template: template(name),
  origin: { kidId: 'kim', jobId },
  created: '2026-12-15',
  ...over,
});

const ids = () => {
  let n = 0;
  return () => `rt-${++n}`;
};

test('a new template waits until its job is approved, then the search finds it', () => {
  const lib = RepresentationLibrary.restore({ templates: [] });
  const newId = ids();
  const source = lib.propose(proposal('job-1'), newId);
  assert.deepEqual(source, { id: 'rt-1', version: 1 });
  assert.deepEqual(lib.search(['zahlenstrahl']), []);
  assert.equal(lib.approved(source), null);

  assert.deepEqual(
    lib.decide('job-1', true).map((v) => [v.id, v.version]),
    [['rt-1', 1]],
  );
  assert.equal(lib.search(['Zahlenstrahl'])[0].id, 'rt-1');
  assert.deepEqual(lib.approved(source), template('Zahlenstrahl'));
  assert.deepEqual(lib.search(['Bruch']), []);
  assert.equal(lib.search([]).length, 1, 'no words lists every approved template');
});

test('a new version rises by one and keeps the old one usable; a rejected job drops its versions', () => {
  const lib = RepresentationLibrary.restore({ templates: [] });
  const newId = ids();
  lib.propose(proposal('job-1'), newId);
  lib.decide('job-1', true);
  const second = lib.propose(proposal('job-2', 'Zahlenstrahl', { id: 'rt-1' }), newId);
  assert.deepEqual(second, { id: 'rt-1', version: 2 });
  assert.throws(() => lib.propose(proposal('job-3', 'Zahlenstrahl', { id: 'rt-1' }), newId), /pending version/);
  assert.equal(lib.search(['zahlenstrahl'])[0].version, 1);
  assert.deepEqual(lib.decide('job-2', false), []);
  assert.equal(lib.version(second)?.status, 'rejected');
  assert.ok(lib.approved({ id: 'rt-1', version: 1 }));
  assert.throws(() => lib.propose(proposal('job-4', 'X', { id: 'rt-9' }), newId), /Unknown template/);
});

test("a commit's changes replay on a library another kid changed meanwhile", () => {
  const mine = RepresentationLibrary.restore({ templates: [] });
  mine.propose(proposal('job-1', 'Bruchstreifen'), () => 'rt-a');
  mine.decide('job-1', true);
  const theirs = RepresentationLibrary.restore({ templates: [] });
  theirs.propose(proposal('job-9', 'Stellenwerttafel'), () => 'rt-b');
  theirs.replay(mine.changes);
  theirs.replay(mine.changes);
  assert.deepEqual(
    theirs.entries.map((e) => [e.id, e.versions.map((v) => v.status)]),
    [
      ['rt-b', ['pending']],
      ['rt-a', ['approved']],
    ],
  );
});

test('the stats count versions per template, and an original names its file per version', () => {
  const lib = RepresentationLibrary.restore({ templates: [] });
  lib.propose(
    proposal('job-1', 'Kreis', { original: { name: 'job-1-0.png', bytes: new Uint8Array([1]) } }),
    () => 'rt-k',
  );
  assert.equal(lib.version({ id: 'rt-k', version: 1 })?.original, 'v1-original.png');
  assert.deepEqual(lib.pendingOf('job-1'), [{ id: 'rt-k', name: 'Kreis', version: 1, original: 'v1-original.png' }]);
  assert.deepEqual(lib.stats(), [{ id: 'rt-k', name: 'Kreis', versions: 1, approved: 0, pending: 1 }]);
});

test('the metadata from Claude is clipped and falls back to the template name', () => {
  const meta = cleanMeta(
    { description: 'x'.repeat(500), keywords: ['a', 'a', '', 7, ...Array(20).fill('k')] },
    'Gitter',
  );
  assert.equal(meta.name, 'Gitter');
  assert.equal(meta.description.length, 300);
  assert.deepEqual(meta.keywords, ['a', '7', 'k']);
});

test("a removed kid's pending versions are rejected, so the template is free for the next job", () => {
  const lib = RepresentationLibrary.restore({ templates: [] });
  const newId = ids();
  const kims = lib.propose(proposal('job-1'), newId);
  const other = lib.propose(proposal('job-2', 'Bruch', { origin: { kidId: 'ana', jobId: 'job-2' } }), newId);
  lib.releaseKid('kim');
  assert.equal(lib.version(kims)?.status, 'rejected');
  assert.equal(lib.version(other)?.status, 'pending');
  assert.deepEqual(lib.propose(proposal('job-3', 'Zahlenstrahl', { id: kims.id }), newId), { id: kims.id, version: 2 });
});
