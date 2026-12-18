import assert from 'node:assert/strict';
import { test } from 'node:test';

import { useTempIbisHome } from '../../../../test/helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-tool-trace-');
const { locked, readKidFile, writeKidFile } = await import('../persistence/storage.ts');
const { inToolTrace, newToolTrace, noteFileRead, tracedCallId } = await import('./toolTrace.ts');

const KID = 'kim';

test('two tool calls at the same time keep their files apart, also through a lock', async () => {
  const [a, b] = [newToolTrace('a'), newToolTrace('b')];
  await Promise.all([
    inToolTrace(a, () =>
      locked('same', async () => {
        assert.equal(tracedCallId(), 'a');
        await readKidFile(KID, 'records.json', []);
        await writeKidFile(KID, 'records.json', []);
      }),
    ),
    inToolTrace(b, () => locked('same', () => readKidFile(KID, 'glossary.json', []))),
  ]);
  assert.deepEqual([[...a.filesRead], [...a.filesWritten]], [['records.json'], ['records.json']]);
  assert.deepEqual([[...b.filesRead], [...b.filesWritten]], [['glossary.json'], []]);
});

test('a write that fails is not a written file', async () => {
  const trace = newToolTrace('a');
  await assert.rejects(inToolTrace(trace, () => writeKidFile('../x', 'records.json', [])));
  assert.equal(trace.filesWritten.size, 0);
});

test('without a trace or after its end nothing is recorded', () => {
  assert.equal(tracedCallId(), undefined);
  noteFileRead('records.json');
  const trace = newToolTrace('a');
  trace.closed = true;
  inToolTrace(trace, () => noteFileRead('records.json'));
  assert.equal(trace.filesRead.size, 0);
});
