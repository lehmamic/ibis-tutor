import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { KidScene } from '../../domain/representations/types.ts';
import { sceneSvg } from './sceneSvg.ts';

const style = { stroke: 'ink', fill: 'none', width: 0.3, dash: false } as const;
const scene: KidScene = {
  size: [120, 30],
  alt: 'Zahlenstrahl <0 & 1>',
  items: [
    { kind: 'line', from: [0, 10], to: [120, 10], style },
    { kind: 'text', at: [5, 20], text: '<b>1</b>', size: 4, anchor: 'middle', bold: false, color: 'ink' },
  ],
  fields: [{ id: 'a', label: 'A', required: true, shape: { kind: 'input', at: [20, 4], width: 14, input: 'number' } }],
};

test('a scene prints at its real size in mm, so the scale of the sheet holds', () => {
  assert.match(sceneSvg(scene), /width="120mm" height="30mm" viewBox="0 0 120 30"/);
});

test('texts are escaped and answer fields print as empty boxes', () => {
  const svg = sceneSvg(scene);
  assert.equal(svg.includes('<b>'), false);
  assert.ok(svg.includes('&lt;b&gt;1&lt;/b&gt;'));
  assert.ok(svg.includes('aria-label="Zahlenstrahl &lt;0 &amp; 1&gt;"'));
  assert.match(svg, /<rect x="13" y="0.5" width="14" height="7"/);
});
