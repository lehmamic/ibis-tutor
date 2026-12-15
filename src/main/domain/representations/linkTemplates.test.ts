import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkTemplates, originalRequests } from './linkTemplates.ts';
import { RepresentationLibrary } from './RepresentationLibrary.ts';
import type { RepresentationTemplate } from './types.ts';

const LINE: RepresentationTemplate = {
  name: 'Strahl',
  size: [100, 40],
  alt: 'Strahl',
  params: { n: { type: 'number', min: 0, max: 100 } },
  draw: [{ type: 'text', at: [10, 20], text: '{n}' }],
};

const ctx = (crops: Map<string, Uint8Array> = new Map()) => {
  let n = 0;
  return { origin: { kidId: 'kim', jobId: 'job-1' }, created: '2026-12-15', newId: () => `rt-${++n}`, crops };
};

const approvedLibrary = () =>
  RepresentationLibrary.restore({
    templates: [
      {
        id: 'rt-ok',
        name: 'Strahl',
        description: '',
        keywords: [],
        versions: [
          { version: 1, status: 'approved', template: LINE, origin: { kidId: 'lea', jobId: 'job-0' }, created: '' },
        ],
      },
    ],
  });

test('a task that uses an approved template gets its snapshot; an unknown one loses its figure', () => {
  const tasks: Record<string, unknown>[] = [
    { representation: { use: { id: 'rt-ok', version: 1 }, values: { n: 4 }, source: { id: 'forged', version: 9 } } },
    { representation: { use: { id: 'rt-none', version: 1 }, values: { n: 4 } } },
  ];
  linkTemplates(tasks, approvedLibrary(), ctx());
  assert.deepEqual(tasks[0].representation, { template: LINE, values: { n: 4 }, source: { id: 'rt-ok', version: 1 } });
  assert.equal(tasks[1].representation, null);
});

test('a new template is proposed once per name and linked to every task that draws it the same way', () => {
  const lib = RepresentationLibrary.restore({ templates: [] });
  const fresh = (n: number, template = LINE) => ({
    original: 'job-1-0.png',
    representation: { template, values: { n }, new: { description: 'Zahlen', keywords: ['Strahl'] } },
  });
  const tasks: Record<string, unknown>[] = [fresh(1), fresh(2), fresh(3, { ...LINE, alt: 'anders' })];
  linkTemplates(tasks, lib, ctx(new Map([['job-1-0.png', new Uint8Array([1])]])));
  const sources = tasks.map((t) => (t.representation as { source?: unknown }).source);
  assert.deepEqual(sources, [{ id: 'rt-1', version: 1 }, { id: 'rt-1', version: 1 }, undefined]);
  assert.equal(lib.entries.length, 1);
  assert.equal(lib.version({ id: 'rt-1', version: 1 })?.original, 'v1-original.png');
  assert.equal(tasks[0].original, 'job-1-0.png');
});

test('only a crop the app made stays on a task; the name comes from the app', () => {
  const tasks: Record<string, unknown>[] = [
    { original: { file: 'a.jpg', box: { x: 0, y: 0.4, w: 1, h: 0.3 } } },
    { original: { file: 'other.jpg', box: { x: 0, y: 0.4, w: 1, h: 0.3 } } },
    { original: { file: 'a.jpg', box: { x: 0, y: 0, w: 1, h: 1 } } },
    { original: '../../secret.png' },
    { original: { file: 'material/a.jpg', box: { x: 0, y: 0.1, w: 1, h: 0.3 } } },
  ];
  assert.deepEqual(originalRequests(tasks, ['a.jpg'], 'job-1'), [
    { name: 'job-1-0.png', file: 'a.jpg', box: { x: 0, y: 0.4, w: 1, h: 0.3 } },
    { name: 'job-1-4.png', file: 'a.jpg', box: { x: 0, y: 0.1, w: 1, h: 0.3 } },
  ]);
  linkTemplates(tasks, RepresentationLibrary.restore({ templates: [] }), ctx());
  assert.deepEqual(
    tasks.map((t) => t.original),
    [undefined, undefined, undefined, undefined, undefined],
    'without a crop that was made, no task keeps an original',
  );
});
