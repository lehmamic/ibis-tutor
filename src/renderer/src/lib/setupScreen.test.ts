import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type AgentTool, type AgentToolState, type PythonTool, type ToolsView } from '../../../shared/views/setup.ts';
import { setupDecision } from './setupScreen.ts';

const agent = (id: string, state: AgentToolState): AgentTool => ({
  id,
  label: id,
  program: id,
  runnable: true,
  state,
  minVersion: '1.0.0',
  installCommand: '',
  updateCommand: '',
  updateInApp: true,
  hasUsage: false,
});
const view = (
  claude: AgentToolState,
  antigravity: AgentToolState = 'missing',
  python: PythonTool = { state: 'ready', version: '3.13' },
): ToolsView => ({
  agents: [agent('claude', claude), agent('antigravity', antigravity)],
  active: 'claude',
  proposed: 'claude',
  python,
  job: null,
  terminal: true,
});
const FRESH = { fresh: true, firstStart: true };
const FIRST = { fresh: false, firstStart: true };

test('a fresh home always shows the choice, also when everything is ready', () => {
  assert.equal(setupDecision(view('ready', 'ready'), FRESH), 'show');
  assert.equal(setupDecision(view('ready'), { fresh: true, firstStart: false }), 'show');
});

test('the decision waits until every agent and Python are checked', () => {
  assert.equal(setupDecision(null, FRESH), 'unknown');
  assert.equal(setupDecision(view('ready', 'checking'), FRESH), 'unknown');
  assert.equal(setupDecision(view('ready', 'missing', { state: 'checking' }), FIRST), 'unknown');
});

test('a known home on a new computer shows the setup only when something of the active agent or Python is missing', () => {
  assert.equal(setupDecision(view('ready', 'missing'), FIRST), 'done');
  assert.equal(setupDecision(view('loggedOut', 'ready'), FIRST), 'show');
  assert.equal(setupDecision(view('tooOld'), FIRST), 'show');
  assert.equal(setupDecision(view('ready', 'missing', { state: 'missing', xcode: false }), FIRST), 'show');
});

test('later starts never wait for the check', () => {
  assert.equal(setupDecision(null, { fresh: false, firstStart: false }), 'done');
});
