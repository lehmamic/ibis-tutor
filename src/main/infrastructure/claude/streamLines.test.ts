import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lineReader } from './streamLines.ts';

test('events are cut at line ends across chunks, broken lines are skipped and the last line counts at the end', () => {
  const events: unknown[] = [];
  const reader = lineReader((e) => events.push(e));
  reader.push('{"a":1}\n{"b"');
  reader.push(':2}\nnot json\n[1]\n\n{"c":3}');
  assert.deepEqual(events, [{ a: 1 }, { b: 2 }]);
  reader.end();
  assert.deepEqual(events, [{ a: 1 }, { b: 2 }, { c: 3 }]);
});
