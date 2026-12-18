import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agentText, clockText, expectedText, resumedText, stepText } from './jobTexts.ts';

test('steps read like what Ibis does, with the file of a batch', () => {
  assert.equal(stepText('material', 'reading', { file: 2, files: 5, pages: 5 }), 'liest Datei 2 von 5');
  assert.equal(stepText('material', 'reading', { files: 1, pages: 4 }), 'liest das Material (4 Seiten)');
  assert.equal(stepText('exercises', 'starting'), 'denkt nach');
  assert.equal(stepText('worksheet-check', 'reading'), 'liest das Foto');
});

test('times are short and calm', () => {
  assert.equal(expectedText({ lowMs: 170_000, highMs: 290_000 }), 'dauert etwa 3–5 Minuten');
  assert.equal(expectedText({ lowMs: 10_000, highMs: 20_000 }), 'dauert etwa 1–2 Minuten');
  assert.equal(clockText(65_400), '1:05');
});

test('a resumed job says where it was', () => {
  const progress = {
    step: 'starting' as const,
    steps: [],
    files: 3,
    pages: 3,
    startedAt: '',
    resumed: { step: 'reading' as const, file: 2 },
    expected: { lowMs: 0, highMs: 0 },
    slowAfterMs: 0,
  };
  assert.equal(
    resumedText('material', progress),
    'Nach dem Neustart wieder aufgenommen. Zuletzt: liest Datei 2 von 3.',
  );
  assert.equal(resumedText('material', { ...progress, resumed: undefined }), null);
});

test('a job names its agent and why another one did it', () => {
  assert.equal(agentText({}), null);
  assert.equal(agentText({ agent: 'claude' }), 'Agent: Claude');
  assert.equal(
    agentText({ agent: 'antigravity', insteadOf: 'claude' }),
    'Agent: Antigravity (das Kontingent von Claude war aufgebraucht)',
  );
});
