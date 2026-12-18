import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type ToolsJob, type ToolsView } from '../../../shared/views/setup.ts';
import { pythonInstalling } from './toolsJob.ts';

const view = (job: ToolsJob | null): ToolsView => ({
  agents: [],
  active: 'claude',
  proposed: 'claude',
  python: { state: 'noPackages', version: '3.12' },
  job,
  terminal: false,
});

const job = (kind: ToolsJob['kind'], running: boolean, ok?: boolean): ToolsJob => ({ kind, running, ok, output: '' });

test('no view or no job is not installing', () => {
  assert.equal(pythonInstalling(null), false);
  assert.equal(pythonInstalling(view(null)), false);
});

test('a running python job is installing', () => {
  assert.equal(pythonInstalling(view(job('python', true))), true);
});

test('a finished python job is not installing, whatever its result', () => {
  assert.equal(pythonInstalling(view(job('python', false, true))), false);
  assert.equal(pythonInstalling(view(job('python', false, false))), false);
});

test('other running jobs do not count as the python install', () => {
  assert.equal(pythonInstalling(view(job('install', true))), false);
  assert.equal(pythonInstalling(view(job('login', true))), false);
});
