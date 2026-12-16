import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Practice } from '../../domain/practice/Practice.ts';
import type { PracticeKind } from '../../domain/practice/types.ts';
import { closedDuringMockExam, MOCK_EXAM } from './mockExam.ts';

const running = (byKind: Partial<Record<PracticeKind, { isDone: boolean; mode: string }>>) => ({
  practices: {
    peek: async (_kidId: string, kind: PracticeKind) => {
      const p = byKind[kind];
      return p ? ({ isDone: p.isDone, info: { mode: p.mode } } as unknown as Practice) : null;
    },
  },
});

test('only a running practice in mode test closes the sheets', async () => {
  await closedDuringMockExam(running({}), 'k');
  await closedDuringMockExam(running({ ibis: { isDone: false, mode: 'learn' } }), 'k');
  await closedDuringMockExam(running({ ibis: { isDone: true, mode: 'test' } }), 'k');
  await assert.rejects(closedDuringMockExam(running({ alone: { isDone: false, mode: 'test' } }), 'k'), MOCK_EXAM);
});
