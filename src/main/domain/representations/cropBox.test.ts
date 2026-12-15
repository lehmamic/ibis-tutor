import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanCropBox, cropPixels } from './cropBox.ts';

test('a crop box lies on the page, is not tiny and never covers more than 60 % of the height', () => {
  assert.deepEqual(cleanCropBox({ x: 0.1, y: 0.3, w: 0.8, h: 0.2 }), { x: 0.1, y: 0.3, w: 0.8, h: 0.2 });
  assert.equal(cleanCropBox({ x: 0.5, y: 0.3, w: 0.8, h: 0.2 }), null, 'past the right edge');
  assert.equal(cleanCropBox({ x: 0, y: 0, w: 1, h: 1 }), null, 'the whole sheet with its head');
  assert.equal(cleanCropBox({ x: 0, y: 0, w: 0.01, h: 0.2 }), null, 'too small');
  assert.equal(cleanCropBox({ x: '0', y: 0, w: 0.5, h: 0.2 }), null);
  assert.equal(cleanCropBox(null), null);
});

test('a box becomes whole pixels inside the photo', () => {
  assert.deepEqual(cropPixels({ x: 0.1, y: 0.5, w: 0.5, h: 0.6 }, 1000, 800), { x: 100, y: 400, w: 500, h: 400 });
});
