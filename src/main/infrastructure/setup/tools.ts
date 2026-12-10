// tools.ts – Is Claude Code there, and is it logged in? And if not: install it and log in, from the app.
//
// Ibis needs the program "claude" (Claude Code) on the computer, logged in with a Claude account.
// Without it the app still works, but Ibis is missing (chat, plan, practice with Ibis, reading material).
// So parents without a terminal can set it up:
//  - check():   `claude --version` and `claude auth status --json`. At start, after a failed talk, and on «Erneut prüfen».
//  - install(): the official installer from claude.ai (no Homebrew, no Node, no admin password).
//               It puts "claude" into ~/.local/bin. Only after the parents agreed in the window.
//  - login():   `claude auth login`. It opens the browser; after logging in there it finishes by itself.
//               If the browser does not come back, the parents paste the code from the page (sendCode).
//  - terminal(): the same command in the Terminal app, if something does not work inside the app (macOS only).
//
// Python is optional: the skills have Python scripts (solve-math-rigorously checks its maths with sympy).
//  - checkPython(): the app's own Python folder (a "venv") is ready if its python runs and was set up for the
//               packages the skills want now (a stamp file with a hash of their requirements.txt).
//               Otherwise we look for Python 3.9 or newer. On macOS /usr/bin/python3 is only asked when Apple's
//               command line tools are there: without them it opens Apple's install window.
//  - installPython(): makes the venv and installs the packages with pip (from pypi.org). Only after the parents agreed.
//  - xcode(): opens Apple's window for the command line tools (macOS). python.org is the other way.
// The real programs are started by the engine (toolsEngine.ts, plugged in by index.ts). This file has the rules only,
// so the tests can use a fake engine.
//
// IBIS_TOOLS_FAKE=missing|loggedOut|ready shows a state without asking the real "claude" (screenshots, trying things out).
// IBIS_PYTHON_FAKE=missing|noPackages|ready does the same for Python.

import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { PythonTool, ToolsJob, ToolsView } from '../../../shared/views/setup.ts';
import { KidError } from '../../domain/KidError.ts';

export type RunResult = { code: number | null; out: string; err: string; missing: boolean };
export type Running = { write(text: string): void; kill(): void };

// What the engine must do.
export interface ToolsEngine {
  platform: NodeJS.Platform;
  run(cmd: string, args: string[], timeoutMs: number): Promise<RunResult>;
  start(
    cmd: string,
    args: string[],
    on: { output(text: string): void; exit(code: number | null, missing: boolean): void | Promise<void> },
  ): Running;
  openUrl(url: string): void;
  openTerminal(command: string): Promise<void>;
  addToPath(folder: string): void;
}

export const CHECK_TIMEOUT_MS = 15_000;
export const JOB_TIMEOUT_MS = 10 * 60_000; // installing or logging in: give up after 10 minutes
const KEEP_OUTPUT = 3000; // characters of output the window shows

// The official installers (https://claude.com/claude-code).
export const INSTALL = {
  unix: 'curl -fsSL https://claude.ai/install.sh | bash',
  windows: 'irm https://claude.ai/install.ps1 | iex',
};
export const installCommand = (platform: NodeJS.Platform) => (platform === 'win32' ? INSTALL.windows : INSTALL.unix);
const LOGIN_COMMAND = 'claude auth login';
export const PYTHON_DOWNLOAD = 'https://www.python.org/downloads/macos/';

// Where we look for Python 3 on the Mac (Homebrew, python.org, then Apple's). The app does not see the PATH of the Terminal.
export const PYTHON_CANDIDATES = [
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/Current/bin/python3',
  '/usr/bin/python3',
];
const MIN_PYTHON = [3, 9];
// Prints the version and the folder of the Python a venv was made from (the sandbox must be allowed to read it).
const ABOUT_PYTHON = "import sys; print('%d.%d.%d' % sys.version_info[:3]); print(sys.base_prefix)";
// In the venv: the hash of the requirements and the Python version it was set up for. The packages belong to one
// Python version (lib/python3.12/…). When Homebrew or python.org moves python3 to a new version, the venv still
// starts but finds no packages: the stamp then no longer matches.
const STAMP = 'ibis-ready.txt';
const stampFor = (hash: string, version: string) => `${hash} ${version.split('.').slice(0, 2).join('.')}`;
// The oldest Claude Code we tested the sandbox with (sandbox.filesystem.denyRead/allowRead, no way out).
// Claude gets Bash for the scripts only with this version or newer.
export const MIN_SANDBOX_CLAUDE = '2.1.337';

export function versionAtLeast(version: string, min: string): boolean {
  const a = version.split(/[.-]/).map((x) => parseInt(x, 10) || 0),
    b = min.split('.').map(Number);
  for (let i = 0; i < b.length; i++) if ((a[i] ?? 0) !== b[i]) return (a[i] ?? 0) > b[i];
  return true;
}
const sandboxOk = (claude: ToolsView['claude']) =>
  claude.state === 'ready' && !!claude.version && versionAtLeast(claude.version, MIN_SANDBOX_CLAUDE);

export function pythonVersionOk(version: string): boolean {
  const [a, b] = version.split('.').map(Number);
  return a > MIN_PYTHON[0] || (a === MIN_PYTHON[0] && b >= MIN_PYTHON[1]);
}

// The shell script that sets up the venv: $1 Python, $2 venv folder, then the requirements files.
export const PYTHON_SETUP = [
  'py="$1"; venv="$2"; shift 2',
  'for r do set -- "$@" -r "$r"; shift; done', // every file becomes «-r file»
  'set -e',
  '"$py" -m venv --clear "$venv"',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check --upgrade pip',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check "$@"',
].join('\n');

// The venv for the skills' scripts. requirements(): the requirements.txt files of the skills.
export type PythonOptions = { venv: string; requirements: () => Promise<string[]> };
// What the sandbox needs to know once Python is ready (see mathShell.ts).
export type MathPython = { venv: string; readable: string[] };

// Terminal colours and links (ESC [ … m, ESC ] 8 ; ; url ESC \) are not for the window.
/* eslint-disable no-control-regex -- terminal escape codes are control characters */
const stripAnsi = (s: string) =>
  s
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\r/g, '');
/* eslint-enable no-control-regex */

// The login page the login command prints. Only links to Anthropic's own pages count.
// Only a whole link counts: one that a space or a line end follows (the output arrives in pieces).
export function loginUrl(text: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  for (const m of text.matchAll(/https:\/\/[^\s\x07\x1b"'<>]+(?=[\s\x07\x1b"'<>])/g)) {
    try {
      const host = new URL(m[0]).hostname;
      if (host === 'claude.ai' || host === 'claude.com' || host.endsWith('.anthropic.com')) return m[0];
    } catch {
      /* not a URL */
    }
  }
  return undefined;
}

// The answer of `claude auth status --json`. null: the answer was not readable (an old Claude Code without this command).
export function readAuthStatus(out: string): { loggedIn: boolean; account?: string } | null {
  try {
    const json = JSON.parse(out.slice(out.indexOf('{')));
    if (typeof json?.loggedIn !== 'boolean') return null;
    const account =
      typeof json.email === 'string'
        ? json.email
        : json.authMethod === 'api_key' || json.apiKeySource
          ? 'API-Schlüssel'
          : undefined;
    return { loggedIn: json.loggedIn, account: json.loggedIn ? account?.slice(0, 80) : undefined };
  } catch {
    return null;
  }
}

export function createTools(
  engine: ToolsEngine,
  push: (view: ToolsView) => void,
  py: PythonOptions,
  fake = process.env.IBIS_TOOLS_FAKE,
  pythonFake = process.env.IBIS_PYTHON_FAKE,
) {
  let claude: ToolsView['claude'] = { state: 'checking' };
  let python: PythonTool = { state: 'checking' };
  let basePython: string | null = null; // the Python a new venv is made from
  let mathPython: MathPython | null = null; // set when the venv is ready
  let job: ToolsJob | null = null;
  let running: Running | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let checking: Promise<ToolsView> | null = null;
  const listeners: ((view: ToolsView) => void)[] = [];

  const view = (): ToolsView => ({
    claude,
    job,
    // Python is ready, but Claude Code is too old to get the scripts (see mathPython()): the window says so.
    python:
      python.state === 'ready' && claude.state === 'ready' && !sandboxOk(claude)
        ? { ...python, claudeTooOld: true }
        : python,
    installCommand: installCommand(engine.platform),
    terminal: engine.platform === 'darwin',
  });
  // The engine room hears it first (Ibis may start again), then the window (its Ibis panel opens a talk).
  const changed = () => {
    const v = view();
    for (const fn of listeners) fn(v);
    push(v);
  };

  async function checkNow(): Promise<ToolsView> {
    await Promise.all([checkClaude(), checkPython()]);
    changed();
    return view();
  }

  async function checkClaude(): Promise<void> {
    if (fake === 'missing' || fake === 'loggedOut' || fake === 'ready') {
      claude =
        fake === 'missing'
          ? { state: 'missing' }
          : fake === 'loggedOut'
            ? { state: 'loggedOut', version: '2.0.0' }
            : { state: 'ready', version: '2.0.0', account: 'eltern@example.com' };
      return;
    }
    const version = await engine.run('claude', ['--version'], CHECK_TIMEOUT_MS);
    if (version.missing || version.code !== 0) {
      claude = {
        state: 'missing',
        problem: version.missing
          ? undefined
          : stripAnsi(version.err || version.out)
              .trim()
              .slice(0, 200) || 'Claude Code startet nicht.',
      };
    } else {
      const v = /\d+\.\d+\.\d+\S*/.exec(version.out)?.[0];
      const status = await engine.run('claude', ['auth', 'status', '--json'], CHECK_TIMEOUT_MS);
      const auth = readAuthStatus(status.out);
      // Without a readable answer we cannot tell: Ibis just tries (an old Claude Code may still be logged in).
      claude = !auth
        ? { state: 'ready', version: v, loginUnknown: true }
        : auth.loggedIn
          ? { state: 'ready', version: v, account: auth.account }
          : { state: 'loggedOut', version: v };
    }
  }

  async function requirementsHash(): Promise<string> {
    const hash = createHash('sha256');
    // By skill name, not by full path: the copy moves with the data folder, the packages stay the same.
    const files = (await py.requirements()).map((file) => ({
      file,
      key: path.relative(path.resolve(file, '../../..'), file),
    }));
    for (const { file, key } of files.sort((a, b) => a.key.localeCompare(b.key)))
      hash.update(key + '\0' + (await fs.readFile(file, 'utf8').catch(() => '')) + '\0');
    return hash.digest('hex');
  }

  // Works out the new state first and sets it at the end, all at once: a job or an install that starts
  // during a check still sees the old, complete state.
  async function checkPython(): Promise<void> {
    const next = await findPython();
    python = next.python;
    basePython = next.base;
    mathPython = next.math;
  }

  async function findPython(): Promise<{ python: PythonTool; base: string | null; math: MathPython | null }> {
    const result = (p: PythonTool, base: string | null = null, math: MathPython | null = null) => ({
      python: p,
      base,
      math,
    });
    if (pythonFake === 'missing' || pythonFake === 'noPackages' || pythonFake === 'ready') {
      return result(
        pythonFake === 'missing'
          ? { state: 'missing', xcode: engine.platform === 'darwin' }
          : pythonFake === 'noPackages'
            ? { state: 'noPackages', version: '3.9.6' }
            : { state: 'ready', version: '3.9.6' },
      );
    }
    if (engine.platform !== 'darwin') return result({ state: 'unsupported' }); // the scripts run only in the macOS sandbox (mathShell.ts)
    // No skill with scripts (or the data folder's drive cannot hold the .venv link, see plugin.ts): nothing to set up.
    if (!(await py.requirements()).length) return result({ state: 'unsupported' });
    // The venv: ready if it runs and was set up for today's requirements.
    const venv = await engine.run(path.join(py.venv, 'bin', 'python3'), ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
    const [venvVersion, basePrefix] = venv.out.trim().split('\n');
    const stamp = venv.code === 0 ? await fs.readFile(path.join(py.venv, STAMP), 'utf8').catch(() => null) : null;
    if (venv.code === 0 && stamp !== null && stamp.trim() === stampFor(await requirementsHash(), venvVersion)) {
      return result({ state: 'ready', version: venvVersion }, null, {
        venv: py.venv,
        readable: [py.venv, basePrefix].filter(Boolean),
      });
    }
    // Otherwise: a Python to make the venv from.
    const xcode = (await engine.run('xcode-select', ['-p'], CHECK_TIMEOUT_MS)).code === 0;
    for (const candidate of PYTHON_CANDIDATES) {
      if (candidate === '/usr/bin/python3' && !xcode) continue; // would open Apple's install window
      const r = await engine.run(candidate, ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
      const version = r.code === 0 ? r.out.trim().split('\n')[0] : '';
      if (version && pythonVersionOk(version))
        return result({ state: 'noPackages', version, update: venv.code === 0 && stamp !== null }, candidate);
    }
    return result({ state: 'missing', xcode: !xcode });
  }

  // Two checks at the same time share one.
  function check(): Promise<ToolsView> {
    if (!checking)
      checking = checkNow().finally(() => {
        checking = null;
      });
    return checking;
  }

  // After a job: a check that starts now. One that is already running started before the job ended (old PATH, no stamp yet).
  async function checkAfterJob(): Promise<ToolsView> {
    await checking?.catch(() => {});
    return check();
  }

  function finish(ok: boolean, error?: string) {
    if (timer) clearTimeout(timer);
    timer = null;
    running = null;
    if (job) job = { ...job, running: false, ok, error, codeWanted: false };
  }

  function startJob(
    kind: ToolsJob['kind'],
    cmd: string,
    args: string[],
    done: (code: number | null, missing: boolean) => Promise<{ ok: boolean; error?: string }>,
  ): ToolsView {
    if (running) throw new KidError('Es läuft schon eine Einrichtung. Warte, bis sie fertig ist.');
    job = { kind, running: true, output: '' };
    const handle = engine.start(cmd, args, {
      output(text) {
        if (!job || job.kind !== kind || running !== handle) return; // late output of a cancelled job stays out
        const output = (job.output + stripAnsi(text)).slice(-KEEP_OUTPUT);
        const url = kind === 'login' ? (loginUrl(output) ?? job.url) : undefined; // the old one may have scrolled out of the kept output
        job = { ...job, output, url, codeWanted: kind === 'login' && /paste code/i.test(output) };
        changed();
      },
      async exit(code, missing) {
        if (running !== handle) return; // cancelled or timed out before
        if (timer) clearTimeout(timer); // the process ended: the check after it is no timeout
        timer = null;
        const result = await done(code, missing); // still "running" meanwhile: no second job, «Abbrechen» still works
        if (running !== handle) return;
        finish(result.ok, result.error);
        changed();
      },
    });
    running = handle;
    timer = setTimeout(() => {
      if (running !== handle) return;
      handle.kill();
      finish(false, 'Das hat zu lange gedauert. Versuch es nochmals oder im Terminal.');
      changed();
    }, JOB_TIMEOUT_MS);
    timer.unref?.();
    changed();
    return view();
  }

  return {
    view,
    check,
    // Hears every new view (the composition root: when Claude becomes ready, Ibis starts again).
    onChange(fn: (view: ToolsView) => void) {
      listeners.push(fn);
    },
    // The venv and what the sandbox may read, or null while Python is not ready.
    // Only with a Claude Code that is known to enforce the sandbox settings (an older one might ignore them).
    mathPython: (): MathPython | null => (mathPython && sandboxOk(claude) ? mathPython : null),

    install(): ToolsView {
      const [cmd, args] =
        engine.platform === 'win32'
          ? ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', INSTALL.windows]]
          : ['/bin/bash', ['-c', `set -o pipefail; ${INSTALL.unix}`]]; // without it a failed download (offline) ends with 0
      return startJob('install', cmd as string, args as string[], async (code) => {
        engine.addToPath(path.join(os.homedir(), '.local', 'bin')); // where the installer puts "claude" (at the front of the PATH)
        const after = await checkAfterJob();
        if (after.claude.state !== 'missing') return { ok: true };
        return {
          ok: false,
          error:
            code === 0
              ? 'Die Installation lief durch, aber Claude Code ist nicht zu finden. Starte Ibis Tutor neu.'
              : 'Die Installation hat nicht geklappt. Ist der Computer mit dem Internet verbunden?',
        };
      });
    },

    login(): ToolsView {
      if (claude.state === 'missing') throw new KidError('Zuerst Claude Code installieren.');
      return startJob('login', 'claude', ['auth', 'login'], async (code, missing) => {
        const after = await checkAfterJob();
        if (after.claude.state === 'ready') return { ok: true };
        return {
          ok: false,
          error: missing
            ? 'Claude Code ist nicht zu finden.'
            : code === 0
              ? 'Die Anmeldung ist nicht angekommen. Versuch es nochmals.'
              : 'Die Anmeldung hat nicht geklappt. Versuch es nochmals.',
        };
      });
    },

    // Makes the app's own Python folder and installs the packages of the skills (from pypi.org).
    async installPython(): Promise<ToolsView> {
      if (python.state !== 'noPackages' || !basePython)
        throw new KidError(python.state === 'ready' ? 'Python ist schon bereit.' : 'Zuerst Python installieren.');
      const requirements = await py.requirements();
      if (!requirements.length) throw new KidError('Kein Skill braucht Python-Pakete.');
      const stamp = stampFor(await requirementsHash(), python.version); // the venv is made from this Python
      return startJob(
        'python',
        '/bin/sh',
        ['-c', PYTHON_SETUP, 'sh', basePython, py.venv, ...requirements],
        async (code) => {
          if (code === 0) await fs.writeFile(path.join(py.venv, STAMP), stamp).catch(() => {});
          await checkAfterJob();
          if (python.state === 'ready') return { ok: true };
          return {
            ok: false,
            error:
              code === 0
                ? 'Die Pakete sind installiert, aber Python startet nicht. Versuch es nochmals.'
                : 'Die Installation hat nicht geklappt. Ist der Computer mit dem Internet verbunden?',
          };
        },
      );
    },

    // macOS: Apple's window for the command line tools. Afterwards «Erneut prüfen».
    async xcode(): Promise<ToolsView> {
      if (engine.platform !== 'darwin') throw new KidError('Das geht nur auf dem Mac.');
      await engine.run('xcode-select', ['--install'], CHECK_TIMEOUT_MS);
      return view();
    },

    openPythonDownload(): void {
      engine.openUrl(PYTHON_DOWNLOAD);
    },

    // The code from the login page, when the browser could not come back to Claude Code by itself.
    sendCode(code: string): ToolsView {
      const clean = String(code ?? '').trim();
      if (!running || job?.kind !== 'login') throw new KidError('Es läuft gerade keine Anmeldung.');
      if (!/^[\w\-#.~]{4,500}$/.test(clean))
        throw new KidError('Der Code sieht nicht richtig aus. Kopiere ihn nochmals von der Seite.');
      running.write(clean + '\n');
      return view();
    },

    // Opens the login page again (only the link Claude Code printed, never one from the window).
    openLoginPage(): void {
      if (job?.kind !== 'login' || !job.url) throw new KidError('Es gibt noch keinen Link zum Anmelden.');
      engine.openUrl(job.url);
    },

    cancel(): ToolsView {
      if (running) {
        running.kill();
        finish(false, 'Abgebrochen.');
        changed();
      }
      return view();
    },

    // Install or log in in the Terminal app instead (macOS). Afterwards «Erneut prüfen» sees the result.
    async terminal(kind: ToolsJob['kind']): Promise<ToolsView> {
      if (engine.platform !== 'darwin')
        throw new KidError('Das geht nur auf dem Mac. Gib den Befehl selbst im Terminal ein.');
      await engine.openTerminal(kind === 'install' ? INSTALL.unix : LOGIN_COMMAND);
      return view();
    },

    stop(): void {
      running?.kill();
      running = null;
      if (timer) clearTimeout(timer);
    },
  };
}

export type Tools = ReturnType<typeof createTools>;
