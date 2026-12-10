import assert from 'node:assert/strict';
import { test } from 'node:test';

import { jsonTokens, markedParts } from './jsonTokens.ts';

const value = { name: 'say "hi"\n', count: -1.5e3, ok: true, none: null, list: [1, 'a'], nested: { deep: false } };

test('a formatted JSON becomes keys, strings, numbers, literals and punctuation, and joins back unchanged', () => {
  const json = JSON.stringify(value, null, 2);
  const tokens = jsonTokens(json);
  assert.equal(tokens.map((t) => t.text).join(''), json);
  const kinds = (kind: string) => tokens.filter((t) => t.kind === kind).map((t) => t.text);
  assert.deepEqual(kinds('key'), ['"name"', '"count"', '"ok"', '"none"', '"list"', '"nested"', '"deep"']);
  assert.deepEqual(kinds('string'), ['"say \\"hi\\"\\n"', '"a"']);
  assert.deepEqual(kinds('number'), ['-1500', '1']);
  assert.deepEqual(kinds('literal'), ['true', 'null', 'false']);
});

test('search hits are marked without regard to case, and text without a hit stays one part', () => {
  assert.deepEqual(markedParts('Job failed, job gone', 'JOB'), [
    { text: 'Job', hit: true },
    { text: ' failed, ', hit: false },
    { text: 'job', hit: true },
    { text: ' gone', hit: false },
  ]);
  assert.deepEqual(markedParts('plain', ''), [{ text: 'plain', hit: false }]);
  assert.deepEqual(markedParts('plain', 'zzz'), [{ text: 'plain', hit: false }]);
});
