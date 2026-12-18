import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentLimit, AgentTool, ToolsView } from '../../../shared/views/setup.ts';
import { canAnswer, limitNote, pauseText } from './agentState.ts';

const RESET = '2026-12-22T12:18:11Z';

const tool = (id: string, label: string, limit?: AgentLimit): AgentTool => ({
  id,
  label,
  program: label,
  runnable: true,
  state: 'ready',
  minVersion: '1.0.0',
  installCommand: '',
  updateCommand: '',
  updateInApp: true,
  hasUsage: false,
  limit,
});

const view = (over: Partial<ToolsView>): ToolsView => ({
  agents: [tool('claude', 'Claude', { level: 'exhausted', resetsAt: RESET }), tool('antigravity', 'Antigravity')],
  active: 'antigravity',
  proposed: 'claude',
  python: { state: 'checking' },
  job: null,
  terminal: true,
  ...over,
});

test('while another agent works the panel shows no pause, and the settings say who works until the reset', () => {
  const v = view({});
  assert.equal(canAnswer(v), true);
  assert.equal(pauseText(v), null);
  assert.match(limitNote(v.agents[0], v)!, /aufgebraucht, neu ab .*22\.12\..* Bis dahin arbeitet Antigravity\.$/);
  assert.equal(limitNote(v.agents[1], v), null);
});

test('when every agent is used up the panel says until when, and nobody stands in', () => {
  const v = view({ active: 'claude', usedUpUntil: RESET });
  assert.equal(canAnswer(v), false);
  assert.match(pauseText(v)!, /^Ibis macht eine Pause: .* neu ab .*22\.12\./);
  assert.doesNotMatch(limitNote(v.agents[0], v)!, /Bis dahin/);
});

test('a warning names no stand-in', () => {
  const v = view({ agents: [tool('claude', 'Claude', { level: 'warning' }), tool('antigravity', 'Antigravity')] });
  assert.equal(limitNote(v.agents[0], v), 'Kontingent: fast aufgebraucht.');
});
