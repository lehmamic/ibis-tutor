import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { fakeComputer } from '../../../../test/fakes/setupComputer.ts';
import { AgentLimits } from '../agents/roster/AgentLimits.ts';
import { PYTHON_DOWNLOAD, pythonVersionOk } from './PythonSetup.ts';
import type { ToolsEngine } from './setupEngine.ts';
import { createTools } from './tools.ts';

const NO_AGENTS = {
  push: () => {},
  setups: [],
  adapters: {},
  order: () => [],
  limits: new AgentLimits(),
  fake: '',
  pythonFake: '',
};

test('pythonVersionOk: 3.9 or newer', () => {
  assert.equal(pythonVersionOk('3.9.6'), true);
  assert.equal(pythonVersionOk('3.12.1'), true);
  assert.equal(pythonVersionOk('3.8.10'), false);
  assert.equal(pythonVersionOk('2.7.18'), false);
});

test("no Python and no command line tools: missing, and Apple's python3 is not asked (it would open a window)", async () => {
  const { tools, state } = await fakeComputer();
  state.python['/usr/bin/python3'] = '3.9.6';
  assert.deepEqual((await tools.check()).python, { state: 'missing', xcode: true });
  assert.equal(tools.mathPython(), null);
});

test("command line tools there: Apple's Python is found, the packages are missing", async () => {
  const { tools, state } = await fakeComputer();
  state.xcode = true;
  state.python['/usr/bin/python3'] = '3.9.6';
  assert.deepEqual((await tools.check()).python, { state: 'noPackages', version: '3.9.6', update: false });
});

test("a Python that is too old does not count; Homebrew's comes first", async () => {
  const { tools, state } = await fakeComputer();
  state.python['/usr/local/bin/python3'] = '3.8.10';
  assert.deepEqual((await tools.check()).python, { state: 'missing', xcode: true });
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  assert.deepEqual((await tools.check()).python, { state: 'noPackages', version: '3.13.0', update: false });
});

test('installPython makes the venv from the found Python, writes the stamp, and then Python is ready', async () => {
  const { tools, state, started, venv, requirements, last } = await fakeComputer();
  Object.assign(state, { installed: true, loggedIn: true, version: '2.1.50' });
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  const v = await tools.python.install();
  assert.equal(v.job?.kind, 'python');
  const s = started[0];
  assert.equal(s.cmd, '/bin/sh');
  assert.deepEqual(s.args.slice(2), ['sh', '/opt/homebrew/bin/python3', venv, requirements]);
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await s.exit(0);
  assert.deepEqual(last().python, { state: 'ready', version: '3.13.0' });
  assert.equal(last().job?.ok, true);
  assert.deepEqual(tools.mathPython(), { venv, readable: [venv, '/base/python'] });
});

test('Python ready: the scripts get it whatever the Claude Code version, because they run in the app sandbox', async () => {
  const { tools, state, started, venv } = await fakeComputer();
  Object.assign(state, { installed: true, loggedIn: true, version: '2.1.50' });
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.python.install();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.deepEqual(tools.view().python, { state: 'ready', version: '3.13.0' });
  assert.notEqual(tools.mathPython(), null);
});

test('the skills want other packages (a skill update): the venv must be set up again', async () => {
  const { tools, state, started, venv, requirements } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.python.install();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.equal(tools.view().python.state, 'ready');
  await fs.writeFile(requirements, 'sympy\nscipy\n');
  assert.deepEqual((await tools.check()).python, { state: 'noPackages', version: '3.13.0', update: true });
  assert.equal(tools.mathPython(), null);
});

test('the data folder moved (the requirements file has another path, same content): Python stays ready', async () => {
  const { tools, state, started, venv } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.python.install();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.equal(tools.view().python.state, 'ready');
  const moved = path.join(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-moved-')),
    'agent-skills/.agents/skills/solve-math-rigorously/scripts/requirements.txt',
  );
  await fs.mkdir(path.dirname(moved), { recursive: true });
  await fs.writeFile(moved, 'sympy\n');
  const tools2 = createTools({
    engine: {
      platform: 'darwin',
      run: async (cmd: string) =>
        cmd.endsWith('bin/python3')
          ? { code: 0, out: '3.13.0\n/base\n', err: '', missing: false }
          : { code: null, out: '', err: '', missing: true },
    } as unknown as ToolsEngine,
    python: { venv, requirements: async () => [moved] },
    ...NO_AGENTS,
  });
  assert.equal((await tools2.check()).python.state, 'ready');
});

test('a failed pip install: no stamp, an error, Python not ready', async () => {
  const { tools, state, started, last } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.python.install();
  state.venvRuns = true;
  await started[0].exit(1);
  assert.equal(last().python.state, 'noPackages');
  assert.equal(last().job?.error, 'installFailed');
});

test("installPython without Python is refused; xcode and python.org open Apple's window and the download page", async () => {
  const { tools, opened } = await fakeComputer();
  await tools.check();
  await assert.rejects(tools.python.install(), /Zuerst Python/);
  tools.python.openDownload();
  assert.deepEqual(opened, [PYTHON_DOWNLOAD]);
  await tools.python.xcode();
});

test('Windows: Python is not offered (no sandbox for the scripts there)', async () => {
  const { tools } = await fakeComputer('win32');
  assert.deepEqual((await tools.check()).python, { state: 'unsupported' });
});

test('installPython during a running check still finds the Python of the last check', async () => {
  const { tools, state } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  const running = tools.check();
  const v = await tools.python.install();
  assert.equal(v.job?.kind, 'python');
  await running;
});

test('no skill with scripts (or no .venv link): Python is not offered', async () => {
  const { tools, state } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  const engine = {
    platform: 'darwin',
    run: async () => ({ code: null, out: '', err: '', missing: true }),
  } as unknown as ToolsEngine;
  const t = createTools({ engine, python: { venv: '/nowhere', requirements: async () => [] }, ...NO_AGENTS });
  assert.deepEqual((await t.check()).python, { state: 'unsupported' });
  await tools.check();
});

test('Homebrew moved python3 to a new version: the venv starts, but its packages are gone, so it is not ready', async () => {
  const { tools, state, started, venv } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.12.1';
  await tools.check();
  await tools.python.install();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.equal(tools.view().python.state, 'ready');
  const stamp = await fs.readFile(path.join(venv, 'ibis-ready.txt'), 'utf8');
  await fs.writeFile(path.join(venv, 'ibis-ready.txt'), stamp.replace(/ 3\.12$/, ' 3.11'));
  assert.equal((await tools.check()).python.state, 'noPackages');
});
