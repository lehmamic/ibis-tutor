import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { AgentView } from '../../../shared/views/settings.ts';
import type { AgentTool, ToolsJob, ToolsView } from '../../../shared/views/setup.ts';
import { agentRows, agentRowState, moved } from './agentList.ts';

const tool = (id: string, over: Partial<AgentTool> = {}): AgentTool => ({
  id,
  label: id.toUpperCase(),
  program: id,
  runnable: true,
  state: 'ready',
  version: '1.2.3',
  minVersion: '1.0.0',
  installCommand: '',
  updateCommand: '',
  updateInApp: true,
  hasUsage: false,
  ...over,
});

const setting = (id: string, over: Partial<AgentView> = {}): AgentView => ({
  id,
  label: id.toUpperCase(),
  enabled: true,
  runnable: true,
  isDefault: false,
  model: 'm',
  savedModel: null,
  fixedModel: null,
  effort: null,
  models: [],
  efforts: [],
  ...over,
});

const view = (agents: AgentTool[], job: ToolsJob | null = null): ToolsView => ({
  agents,
  active: 'claude',
  proposed: 'claude',
  python: { state: 'checking' },
  job,
  terminal: true,
});

const job = (over: Partial<ToolsJob>): ToolsJob => ({ kind: 'install', running: true, output: '', ...over });

test('the rows follow the saved order and carry position, default and switch', () => {
  const rows = agentRows(view([tool('claude'), tool('codex')]), [
    setting('codex', { isDefault: true }),
    setting('claude', { enabled: false }),
  ]);
  assert.deepEqual(
    rows.map((r) => [r.id, r.position, r.isDefault, r.enabled, r.version]),
    [
      ['codex', 1, true, true, '1.2.3'],
      ['claude', 2, false, false, '1.2.3'],
    ],
  );
});

test('while the settings load, the rows keep the order of the tools and nothing is the default', () => {
  const rows = agentRows(view([tool('claude'), tool('codex')]), null);
  assert.deepEqual(
    rows.map((r) => [r.id, r.position, r.isDefault, r.enabled]),
    [
      ['claude', 1, false, false],
      ['codex', 2, false, false],
    ],
  );
});

test('an agent the settings do not know comes last, one the tools do not know is left out', () => {
  const rows = agentRows(view([tool('claude'), tool('codex')]), [setting('gone'), setting('codex')]);
  assert.deepEqual(
    rows.map((r) => [r.id, r.position]),
    [
      ['codex', 1],
      ['claude', 2],
    ],
  );
});

test('an agent Ibis cannot work with is never shown as switched on', () => {
  const [row] = agentRows(view([tool('codex', { runnable: false })]), [setting('codex', { runnable: false })]);
  assert.equal(row.runnable, false);
  assert.equal(row.enabled, false);
});

test('every state of the program has its text and tone', () => {
  const state = (over: Partial<AgentTool>) => {
    const agent = tool('claude', over);
    return agentRowState(agent, view([agent]));
  };
  assert.deepEqual(state({ state: 'checking' }), { text: 'Wird geprüft …', tone: 'busy' });
  assert.deepEqual(state({ state: 'missing' }), { text: 'Nicht installiert', tone: 'off' });
  assert.deepEqual(state({ state: 'tooOld' }), { text: 'Zu alt', tone: 'warn' });
  assert.deepEqual(state({ state: 'loggedOut' }), { text: 'Installiert, nicht angemeldet', tone: 'warn' });
  assert.deepEqual(state({}), { text: 'Bereit', tone: 'good' });
  assert.deepEqual(state({ limit: { level: 'warning' } }), { text: 'Bereit', tone: 'good' });
  assert.deepEqual(state({ limit: { level: 'exhausted' } }), { text: 'Kontingent aufgebraucht', tone: 'warn' });
});

test('a running job shows only at its own agent and wins over the state of the program', () => {
  const claude = tool('claude', { state: 'missing' });
  const codex = tool('codex');
  const texts = (j: ToolsJob) => [claude, codex].map((a) => agentRowState(a, view([claude, codex], j)).text);
  assert.deepEqual(texts(job({ agentId: 'claude' })), ['Wird installiert …', 'Bereit']);
  assert.deepEqual(texts(job({ agentId: 'codex', kind: 'update' })), ['Nicht installiert', 'Wird aktualisiert …']);
  assert.deepEqual(texts(job({ agentId: 'codex', kind: 'login' })), ['Nicht installiert', 'Anmeldung läuft …']);
  assert.deepEqual(texts(job({ kind: 'python' })), ['Nicht installiert', 'Bereit']);
  assert.deepEqual(texts(job({ agentId: 'claude', running: false })), ['Nicht installiert', 'Bereit']);
});

test('moving swaps with the neighbour and stops at both ends', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id }));
  const ids = (id: string, step: -1 | 1) => moved(list, id, step).map((a) => a.id);
  assert.deepEqual(ids('b', -1), ['b', 'a', 'c']);
  assert.deepEqual(ids('b', 1), ['a', 'c', 'b']);
  assert.deepEqual(ids('a', -1), ['a', 'b', 'c']);
  assert.deepEqual(ids('c', 1), ['a', 'b', 'c']);
  assert.deepEqual(ids('x', 1), ['a', 'b', 'c']);
});
