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

test('a character split across two chunks stays whole, and plain text lines go to onText', () => {
  const events: unknown[] = [];
  const texts: string[] = [];
  const reader = lineReader(
    (e) => events.push(e),
    (line) => texts.push(line),
  );
  const bytes = Buffer.from('{"w":"Übung"}\nplain\n');
  reader.push(bytes.subarray(0, 7));
  reader.push(bytes.subarray(7));
  reader.end();
  assert.deepEqual(events, [{ w: 'Übung' }]);
  assert.deepEqual(texts, ['plain']);
});

test('an event that was cut off is dropped and never handed on as text', () => {
  const events: unknown[] = [];
  const texts: string[] = [];
  const reader = lineReader(
    (e) => events.push(e),
    (line) => texts.push(line),
  );
  reader.push('{"type":"assistant","text":"An ans\nError: killed\n{"type":"assistant","text":"Ano');
  reader.end();
  assert.deepEqual(events, []);
  assert.deepEqual(texts, ['Error: killed']);
});
