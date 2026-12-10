// tools.test.ts – Is Claude Code there and logged in, and setting it up from the app (tools.ts).
// The engine (the real programs) is replaced by a fake one: no installer runs, no browser opens.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import type { ToolsView } from '../../../shared/views/setup.ts';
import {
  createTools,
  INSTALL,
  loginUrl,
  MIN_SANDBOX_CLAUDE,
  PYTHON_DOWNLOAD,
  pythonVersionOk,
  readAuthStatus,
  type RunResult,
  type ToolsEngine,
  versionAtLeast,
} from './tools.ts';

type Started = {
  cmd: string;
  args: string[];
  written: string[];
  killed: boolean;
  output(t: string): void;
  exit(code: number | null, missing?: boolean): Promise<void>;
};

// A computer where `claude` and Python answer as the test says.
// python: the Pythons that are installed (path → version). xcode: Apple's command line tools are there.
// The venv folder and the requirements file are real files in a temp folder (the stamp is read from disk).
async function fakeComputer(platform: NodeJS.Platform = 'darwin') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-tools-'));
  const venv = path.join(dir, 'venv');
  const requirements = path.join(dir, 'claude-plugin/skills/solve-math-rigorously/scripts/requirements.txt'); // like the copy in the data folder
  await fs.mkdir(path.dirname(requirements), { recursive: true });
  await fs.writeFile(requirements, 'sympy\n');
  const state = {
    installed: false,
    loggedIn: false,
    version: '2.1.0',
    statusOut: '' as string | null,
    python: {} as Record<string, string>,
    xcode: false,
    venvRuns: false,
  };
  const started: Started[] = [];
  const opened: string[] = [];
  const terminal: string[] = [];
  const paths: string[] = [];
  const ok = (out: string): RunResult => ({ code: 0, out, err: '', missing: false });
  const engine: ToolsEngine = {
    platform,
    async run(cmd, args) {
      const missing = { code: null, out: '', err: '', missing: true };
      if (cmd === 'xcode-select')
        return args[0] === '-p' ? { code: state.xcode ? 0 : 2, out: '', err: '', missing: false } : ok('');
      if (cmd === path.join(venv, 'bin', 'python3'))
        return state.venvRuns ? ok(`${Object.values(state.python)[0] ?? '3.12.1'}\n/base/python\n`) : missing; // made from the Python found
      if (state.python[cmd]) {
        if (cmd === '/usr/bin/python3' && !state.xcode)
          throw new Error("must not ask Apple's python3 without the command line tools");
        return ok(`${state.python[cmd]}\n/base/python\n`);
      }
      if (cmd !== 'claude' || !state.installed) return missing;
      if (args[0] === '--version') return ok(`${state.version} (Claude Code)\n`);
      if (state.statusOut !== '') return ok(state.statusOut ?? '');
      return ok(
        JSON.stringify({
          loggedIn: state.loggedIn,
          authMethod: state.loggedIn ? 'claude.ai' : 'none',
          ...(state.loggedIn ? { email: 'eltern@example.com' } : {}),
        }),
      );
    },
    start(cmd, args, on) {
      const s: Started = {
        cmd,
        args,
        written: [],
        killed: false,
        output: (t) => on.output(t),
        exit: async (code, missing = false) => {
          await on.exit(code, missing);
        }, // waits for the check after it
      };
      started.push(s);
      return {
        write: (t) => s.written.push(t),
        kill: () => {
          s.killed = true;
        },
      };
    },
    openUrl: (url) => opened.push(url),
    openTerminal: async (command) => {
      terminal.push(command);
    },
    addToPath: (folder) => paths.push(folder),
  };
  const views: ToolsView[] = [];
  const tools = createTools(engine, (v) => views.push(v), { venv, requirements: async () => [requirements] }, '', '');
  return { tools, state, started, opened, terminal, paths, views, venv, requirements, last: () => views.at(-1)! };
}

test('not installed: the check says missing', async () => {
  const { tools } = await fakeComputer();
  assert.equal(tools.view().claude.state, 'checking');
  const v = await tools.check();
  assert.deepEqual(v.claude, { state: 'missing', problem: undefined });
  assert.equal(v.installCommand, INSTALL.unix);
  assert.equal(v.terminal, true);
});

test('installed and logged out, then logged in: version and account', async () => {
  const { tools, state } = await fakeComputer();
  state.installed = true;
  assert.deepEqual((await tools.check()).claude, { state: 'loggedOut', version: '2.1.0' });
  state.loggedIn = true;
  assert.deepEqual((await tools.check()).claude, { state: 'ready', version: '2.1.0', account: 'eltern@example.com' });
});

test('an old Claude Code without «auth status»: Ibis just tries (ready, login unknown)', async () => {
  const { tools, state } = await fakeComputer();
  state.installed = true;
  state.statusOut = "error: unknown command 'auth'";
  assert.deepEqual((await tools.check()).claude, { state: 'ready', version: '2.1.0', loginUnknown: true });
});

test('two checks at the same time share one', async () => {
  const { tools } = await fakeComputer();
  const [a, b] = [tools.check(), tools.check()];
  assert.equal(a, b);
  await a;
});

test('install runs the official installer, adds ~/.local/bin to PATH and checks again', async () => {
  const { tools, state, started, paths, last } = await fakeComputer();
  await tools.check();
  const v = tools.install();
  assert.equal(v.job?.kind, 'install');
  assert.equal(v.job?.running, true);
  assert.deepEqual([started[0].cmd, ...started[0].args], ['/bin/bash', '-c', `set -o pipefail; ${INSTALL.unix}`]);
  started[0].output('\x1b[32mInstalling Claude Code…\x1b[0m\r\n');
  assert.equal(last().job?.output, 'Installing Claude Code…\n'); // no terminal colours in the window
  assert.throws(() => tools.install(), /läuft schon/); // only one at a time
  state.installed = true;
  await started[0].exit(0);
  assert.match(paths[0], /\.local[\\/]bin$/);
  assert.equal(last().job?.running, false);
  assert.equal(last().job?.ok, true);
  assert.equal(last().claude.state, 'loggedOut');
});

test('a failed install says what to check', async () => {
  const { tools, started, last } = await fakeComputer();
  tools.install();
  await started[0].exit(1);
  assert.equal(last().job?.ok, false);
  assert.match(last().job!.error!, /Internet/);
});

test('on Windows the PowerShell installer runs, and there is no Terminal button', async () => {
  const { tools, started } = await fakeComputer('win32');
  const v = tools.install();
  assert.equal(started[0].cmd, 'powershell.exe');
  assert.equal(started[0].args.at(-1), INSTALL.windows);
  assert.equal(v.terminal, false);
  await assert.rejects(tools.terminal('install'), /nur auf dem Mac/);
});

test('login: shows the page link, takes a pasted code, and is ready when Claude says so', async () => {
  const { tools, state, started, opened, last } = await fakeComputer();
  state.installed = true;
  await tools.check();
  tools.login();
  assert.deepEqual([started[0].cmd, ...started[0].args], ['claude', 'auth', 'login']);
  // Claude Code prints the link twice: as a terminal link (OSC 8) and as text
  started[0].output(
    "Opening browser to sign in…\nIf the browser didn't open, visit:\n\x1b]8;;https://claude.ai/oauth/authorize?code=true&state=abc\x07https://claude.ai/oauth/authorize?code=true&state=abc\x1b]8;;\x07\nPaste code here if prompted > ",
  );
  assert.equal(last().job?.url, 'https://claude.ai/oauth/authorize?code=true&state=abc');
  assert.equal(last().job?.codeWanted, true);
  tools.openLoginPage();
  assert.deepEqual(opened, ['https://claude.ai/oauth/authorize?code=true&state=abc']);
  assert.throws(() => tools.sendCode('bad code; rm -rf'), /nicht richtig/);
  tools.sendCode('  abc-123#xyz  ');
  assert.deepEqual(started[0].written, ['abc-123#xyz\n']);
  state.loggedIn = true;
  await started[0].exit(0);
  assert.equal(last().job?.ok, true);
  assert.equal(last().claude.state, 'ready');
});

test('login needs Claude Code first, and a login that did not arrive says so', async () => {
  const { tools, state, started, last } = await fakeComputer();
  await tools.check();
  assert.throws(() => tools.login(), /Zuerst Claude Code installieren/);
  state.installed = true;
  await tools.check();
  tools.login();
  await started[0].exit(0); // the command ended, but Claude is still logged out
  assert.equal(last().job?.ok, false);
  assert.match(last().job!.error!, /nicht angekommen/);
});

test('cancel stops the running job; a late end changes nothing', async () => {
  const { tools, state, started, last } = await fakeComputer();
  state.installed = true;
  await tools.check();
  tools.login();
  tools.cancel();
  assert.equal(started[0].killed, true);
  assert.equal(last().job?.running, false);
  assert.equal(last().job?.error, 'Abgebrochen.');
  state.loggedIn = true;
  await started[0].exit(0);
  assert.equal(last().job?.error, 'Abgebrochen.');
  assert.throws(() => tools.sendCode('abcdef'), /keine Anmeldung/);
});

test('the Terminal gets the installer or the login command', async () => {
  const { tools, terminal } = await fakeComputer();
  await tools.terminal('install');
  await tools.terminal('login');
  assert.deepEqual(terminal, [INSTALL.unix, 'claude auth login']);
});

test('onChange hears every view (index.ts restarts Ibis when Claude becomes ready)', async () => {
  const { tools, state } = await fakeComputer();
  const seen: string[] = [];
  tools.onChange((v) => seen.push(v.claude.state));
  state.installed = true;
  state.loggedIn = true;
  await tools.check();
  assert.deepEqual(seen, ['ready']);
});

test('IBIS_TOOLS_FAKE shows a state without asking the real claude', async () => {
  const engine = {
    platform: 'darwin',
    run: () => {
      throw new Error('must not run');
    },
  } as unknown as ToolsEngine;
  const tools = createTools(
    engine,
    () => {},
    { venv: '/nowhere', requirements: async () => [] },
    'loggedOut',
    'noPackages',
  );
  const v = await tools.check();
  assert.equal(v.claude.state, 'loggedOut');
  assert.equal(v.python.state, 'noPackages');
});

test("loginUrl only takes Anthropic's pages", () => {
  assert.equal(loginUrl('visit https://evil.example.com/claude.ai now'), undefined);
  assert.equal(
    loginUrl('go to https://console.anthropic.com/oauth?x=1 please'),
    'https://console.anthropic.com/oauth?x=1',
  );
});

test('readAuthStatus reads the JSON, also with a line before it, and nothing else', () => {
  assert.deepEqual(readAuthStatus('{"loggedIn":true,"email":"a@b.ch"}'), { loggedIn: true, account: 'a@b.ch' });
  assert.deepEqual(readAuthStatus('note\n{"loggedIn":false,"email":"a@b.ch"}'), {
    loggedIn: false,
    account: undefined,
  });
  assert.equal(readAuthStatus('not json'), null);
  assert.equal(readAuthStatus('{"other":1}'), null);
});

// ---------- Python for the skills' scripts ----------

test('pythonVersionOk: 3.9 or newer', () => {
  assert.equal(pythonVersionOk('3.9.6'), true);
  assert.equal(pythonVersionOk('3.12.1'), true);
  assert.equal(pythonVersionOk('3.8.10'), false);
  assert.equal(pythonVersionOk('2.7.18'), false);
});

test("no Python and no command line tools: missing, and Apple's python3 is not asked (it would open a window)", async () => {
  const { tools, state } = await fakeComputer();
  state.python['/usr/bin/python3'] = '3.9.6'; // the stub that only works with the command line tools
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
  Object.assign(state, { installed: true, loggedIn: true, version: MIN_SANDBOX_CLAUDE });
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  const v = await tools.installPython();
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

test('Python ready, but Claude Code too old for the sandbox (or not ready): no scripts for Claude', async () => {
  const { tools, state, started, venv } = await fakeComputer();
  Object.assign(state, { installed: true, loggedIn: true, version: '2.1.0' });
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.installPython();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.deepEqual(tools.view().python, { state: 'ready', version: '3.13.0', claudeTooOld: true }); // the window says why
  assert.equal(tools.mathPython(), null);
  state.version = '2.2.0';
  await tools.check();
  assert.notEqual(tools.mathPython(), null);
  state.loggedIn = false;
  await tools.check();
  assert.equal(tools.mathPython(), null);
});

test('versionAtLeast compares numbers, not text', () => {
  assert.equal(versionAtLeast('2.1.337', '2.1.337'), true);
  assert.equal(versionAtLeast('2.10.0', '2.9.0'), true);
  assert.equal(versionAtLeast('2.1.99', '2.1.337'), false);
  assert.equal(versionAtLeast('3.0.0-beta', '2.1.337'), true);
});

test('a job that ends while an older check runs gets a fresh check, not the old answer', async () => {
  const { tools, state, started, last } = await fakeComputer();
  await tools.check();
  tools.install();
  const old = tools.check(); // runs while claude is still missing
  state.installed = true;
  state.loggedIn = true;
  await started[0].exit(0);
  await old;
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(last().job?.ok, true);
  assert.equal(last().claude.state, 'ready');
});

test('loginUrl takes a link only once it is whole (a space or line end after it)', () => {
  assert.equal(loginUrl('open https://claude.ai/oauth/authorize?x=1&state=ab'), undefined);
  assert.equal(
    loginUrl('open https://claude.ai/oauth/authorize?x=1&state=abcd\n'),
    'https://claude.ai/oauth/authorize?x=1&state=abcd',
  );
});

test('the skills want other packages (a skill update): the venv must be set up again', async () => {
  const { tools, state, started, venv, requirements } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.installPython();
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
  await tools.installPython();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true;
  await started[0].exit(0);
  assert.equal(tools.view().python.state, 'ready');
  // The same skill in a new data folder.
  const moved = path.join(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-moved-')),
    'claude-plugin/skills/solve-math-rigorously/scripts/requirements.txt',
  );
  await fs.mkdir(path.dirname(moved), { recursive: true });
  await fs.writeFile(moved, 'sympy\n');
  const tools2 = createTools(
    {
      platform: 'darwin',
      run: async (cmd: string) =>
        cmd.endsWith('bin/python3')
          ? { code: 0, out: '3.13.0\n/base\n', err: '', missing: false }
          : { code: null, out: '', err: '', missing: true },
    } as unknown as ToolsEngine,
    () => {},
    { venv, requirements: async () => [moved] },
    '',
    '',
  );
  assert.equal((await tools2.check()).python.state, 'ready');
});

test('a failed pip install: no stamp, an error, Python not ready', async () => {
  const { tools, state, started, last } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.13.0';
  await tools.check();
  await tools.installPython();
  state.venvRuns = true; // the venv was made, but pip failed
  await started[0].exit(1);
  assert.equal(last().python.state, 'noPackages');
  assert.match(last().job?.error ?? '', /Internet/);
});

test("installPython without Python is refused; xcode and python.org open Apple's window and the download page", async () => {
  const { tools, opened } = await fakeComputer();
  await tools.check();
  await assert.rejects(tools.installPython(), /Zuerst Python/);
  tools.openPythonDownload();
  assert.deepEqual(opened, [PYTHON_DOWNLOAD]);
  await tools.xcode();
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
  const v = await tools.installPython(); // must not say «Zuerst Python installieren»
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
  const t = createTools(engine, () => {}, { venv: '/nowhere', requirements: async () => [] }, '', '');
  assert.deepEqual((await t.check()).python, { state: 'unsupported' });
  await tools.check();
});

test('the macOS install fails when the download fails (pipefail), not only when bash does', async () => {
  const { tools, started } = await fakeComputer();
  await tools.check();
  tools.install();
  assert.match(started[0].args[1], /^set -o pipefail; curl /);
});

test('Homebrew moved python3 to a new version: the venv starts, but its packages are gone, so it is not ready', async () => {
  const { tools, state, started, venv } = await fakeComputer();
  state.python['/opt/homebrew/bin/python3'] = '3.12.1';
  await tools.check();
  await tools.installPython();
  await fs.mkdir(venv, { recursive: true });
  state.venvRuns = true; // the fake venv answers 3.12.1
  await started[0].exit(0);
  assert.equal(tools.view().python.state, 'ready');
  const stamp = await fs.readFile(path.join(venv, 'ibis-ready.txt'), 'utf8');
  await fs.writeFile(path.join(venv, 'ibis-ready.txt'), stamp.replace(/ 3\.12$/, ' 3.11')); // made with another version
  assert.equal((await tools.check()).python.state, 'noPackages');
});
