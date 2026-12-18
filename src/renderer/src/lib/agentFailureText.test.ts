import assert from 'node:assert/strict';
import { test } from 'node:test';

import { agentFailureText } from './agentFailureText.ts';

test('a failed call names the program and the log area of its agent', () => {
  for (const [id, program] of [
    ['claude', 'Claude Code'],
    ['antigravity', 'Antigravity'],
    ['codex', 'Codex'],
  ]) {
    const { what, parents } = agentFailureText('failed', { id, program });
    assert.equal(what, `${program} hatte einen Fehler.`);
    assert.ok(parents.includes(`(Bereich «${id}»)`), parents);
  }
});
