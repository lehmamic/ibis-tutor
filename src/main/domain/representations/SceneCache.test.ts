import assert from 'node:assert/strict';
import { test } from 'node:test';

import { SceneCache } from './SceneCache.ts';
import type { Scene } from './types.ts';

const scene = (alt: string): Scene => ({ size: [10, 10], alt, items: [], fields: [] });

const counted = (cache: SceneCache) => {
  const resolved: string[] = [];
  const get = (key: string, result: Scene | null = scene(key)) =>
    cache.get(key, () => {
      resolved.push(key);
      return result;
    });
  return { get, resolved };
};

test('a key is resolved once and gives the same scene again', () => {
  const { get, resolved } = counted(new SceneCache(2));
  assert.equal(get('a'), get('a'));
  assert.deepEqual(resolved, ['a']);
});

test('a figure without a scene is remembered too', () => {
  const { get, resolved } = counted(new SceneCache(2));
  assert.equal(get('a', null), null);
  assert.equal(get('a', null), null);
  assert.deepEqual(resolved, ['a']);
});

test('above the limit the least recently used scene goes first', () => {
  const { get, resolved } = counted(new SceneCache(2));
  get('a');
  get('b');
  get('a');
  get('c');
  get('a');
  assert.deepEqual(resolved, ['a', 'b', 'c']);
  get('b');
  assert.deepEqual(resolved, ['a', 'b', 'c', 'b']);
});

test('an error while resolving is thrown and not remembered', () => {
  const cache = new SceneCache(2);
  assert.throws(
    () =>
      cache.get('a', () => {
        throw new TypeError('broken');
      }),
    TypeError,
  );
  assert.equal(cache.get('a', () => scene('a'))?.alt, 'a');
});
