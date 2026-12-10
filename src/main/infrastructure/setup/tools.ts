import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import type { PythonTool, ToolsJob, ToolsView } from '../../../shared/views/setup.ts';
import { KidError } from '../../domain/KidError.ts';
import { stripAnsi } from '../system/stripAnsi.ts';
import { appLogger } from '../system/SwitchableLogger.ts';

export type RunResult = { code: number | null; out: string; err: string; missing: boolean };
export type Running = { write(text: string): void; kill(): void };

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
  which(name: string): string | undefined;
}

export const CHECK_TIMEOUT_MS = 15_000;
export const JOB_TIMEOUT_MS = 10 * 60_000;
const KEEP_OUTPUT_CHARS = 3000;

export const INSTALL = {
  unix: 'curl -fsSL https://claude.ai/install.sh | bash',
  windows: 'irm https://claude.ai/install.ps1 | iex',
};
export const installCommand = (platform: NodeJS.Platform) => (platform === 'win32' ? INSTALL.windows : INSTALL.unix);
const LOGIN_COMMAND = 'claude auth login';
const FAKE_PATH = '/usr/local/bin/claude';
export const PYTHON_DOWNLOAD = 'https://www.python.org/downloads/macos/';

// Why: fixed paths, because the app does not see the PATH of the Terminal.
export const PYTHON_CANDIDATES = [
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/Current/bin/python3',
  '/usr/bin/python3',
];
const MIN_PYTHON = [3, 9];
// Why sys.base_prefix: the sandbox must be allowed to read the Python the venv was made from.
const ABOUT_PYTHON = "import sys; print('%d.%d.%d' % sys.version_info[:3]); print(sys.base_prefix)";
// Why the Python version is in the stamp: after python3 moves to a new version, the venv starts but finds no packages.
const STAMP = 'ibis-ready.txt';
const stampFor = (hash: string, version: string) => `${hash} ${version.split('.').slice(0, 2).join('.')}`;
// Why: the oldest Claude Code we tested the sandbox with; older ones might ignore it, so they get no Bash.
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

export const PYTHON_SETUP = [
  'py="$1"; venv="$2"; shift 2',
  'for r do set -- "$@" -r "$r"; shift; done',
  'set -e',
  '"$py" -m venv --clear "$venv"',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check --upgrade pip',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check "$@"',
].join('\n');

export type PythonOptions = { venv: string; requirements: () => Promise<string[]> };
export type MathPython = { venv: string; readable: string[] };

// Why: only Anthropic's own pages, and only a whole link, because the output arrives in pieces.
export function loginUrl(text: string): string | undefined {
  // eslint-disable-next-line no-control-regex
  for (const m of text.matchAll(/https:\/\/[^\s\x07\x1b"'<>]+(?=[\s\x07\x1b"'<>])/g)) {
    if (isAnthropicLink(m[0])) return m[0];
  }
  return undefined;
}

function isAnthropicLink(link: string): boolean {
  if (!URL.canParse(link)) return false;
  const host = new URL(link).hostname;
  return host === 'claude.ai' || host === 'claude.com' || host.endsWith('.anthropic.com');
}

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
  let basePython: string | null = null;
  let mathPython: MathPython | null = null;
  let job: ToolsJob | null = null;
  let running: Running | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let checking: Promise<ToolsView> | null = null;
  const listeners: ((view: ToolsView) => void)[] = [];

  const view = (): ToolsView => ({
    claude,
    job,
    python:
      python.state === 'ready' && claude.state === 'ready' && !sandboxOk(claude)
        ? { ...python, claudeTooOld: true }
        : python,
    installCommand: installCommand(engine.platform),
    terminal: engine.platform === 'darwin',
  });
  // Why this order: the engine room hears it first (Ibis may start again),
  // then the window (its Ibis panel opens a talk).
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
            ? { state: 'loggedOut', version: '2.0.0', path: FAKE_PATH }
            : { state: 'ready', version: '2.0.0', account: 'eltern@example.com', path: FAKE_PATH };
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
      const where = engine.which('claude');
      const found = where ? { path: where } : {};
      const status = await engine.run('claude', ['auth', 'status', '--json'], CHECK_TIMEOUT_MS);
      const auth = readAuthStatus(status.out);
      // Why ready without a readable answer: an old Claude Code without `auth status` may still be logged in.
      claude = !auth
        ? { state: 'ready', version: v, loginUnknown: true, ...found }
        : auth.loggedIn
          ? { state: 'ready', version: v, account: auth.account, ...found }
          : { state: 'loggedOut', version: v, ...found };
    }
  }

  async function requirementsHash(): Promise<string> {
    const hash = createHash('sha256');
    // Why by skill name, not by full path: the copy moves with the data folder, the packages stay the same.
    const files = (await py.requirements()).map((file) => ({
      file,
      key: path.relative(path.resolve(file, '../../..'), file),
    }));
    // Why silent: a missing requirements file counts as empty, so the hash changes and Python is set up again.
    for (const { file, key } of files.sort((a, b) => a.key.localeCompare(b.key)))
      hash.update(key + '\0' + (await fs.readFile(file, 'utf8').catch(() => '')) + '\0');
    return hash.digest('hex');
  }

  // Why all at once at the end: a job or an install that starts during a check still sees the old, complete state.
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
    // Why: the scripts run only in the macOS sandbox (mathShell.ts).
    if (engine.platform !== 'darwin') return result({ state: 'unsupported' });
    if (!(await py.requirements()).length) return result({ state: 'unsupported' });
    const venv = await engine.run(path.join(py.venv, 'bin', 'python3'), ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
    const [venvVersion, basePrefix] = venv.out.trim().split('\n');
    // Why silent: no stamp means Python is not set up yet.
    const stamp = venv.code === 0 ? await fs.readFile(path.join(py.venv, STAMP), 'utf8').catch(() => null) : null;
    if (venv.code === 0 && stamp !== null && stamp.trim() === stampFor(await requirementsHash(), venvVersion)) {
      return result({ state: 'ready', version: venvVersion }, null, {
        venv: py.venv,
        readable: [py.venv, basePrefix].filter(Boolean),
      });
    }
    const xcode = (await engine.run('xcode-select', ['-p'], CHECK_TIMEOUT_MS)).code === 0;
    for (const candidate of PYTHON_CANDIDATES) {
      // Why: without the command line tools, Apple's /usr/bin/python3 opens an install window.
      if (candidate === '/usr/bin/python3' && !xcode) continue;
      const r = await engine.run(candidate, ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
      const version = r.code === 0 ? r.out.trim().split('\n')[0] : '';
      if (version && pythonVersionOk(version))
        return result({ state: 'noPackages', version, update: venv.code === 0 && stamp !== null }, candidate);
    }
    return result({ state: 'missing', xcode: !xcode });
  }

  function check(): Promise<ToolsView> {
    if (!checking)
      checking = checkNow().finally(() => {
        checking = null;
      });
    return checking;
  }

  // Why a new check: one already running started before the job ended (old PATH, no stamp yet).
  async function checkAfterJob(): Promise<ToolsView> {
    // Why silent: the running check shows its own result; only its end matters here.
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
        if (!job || job.kind !== kind || running !== handle) return;
        const output = (job.output + stripAnsi(text)).slice(-KEEP_OUTPUT_CHARS);
        // Why: the old link may have scrolled out of the kept output.
        const url = kind === 'login' ? (loginUrl(output) ?? job.url) : undefined;
        job = { ...job, output, url, codeWanted: kind === 'login' && /paste code/i.test(output) };
        changed();
      },
      async exit(code, missing) {
        if (running !== handle) return;
        if (timer) clearTimeout(timer);
        timer = null;
        // Why finish only after done(): still "running" meanwhile, so no second job starts
        // and «Abbrechen» still works.
        const result = await done(code, missing);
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
    onChange(fn: (view: ToolsView) => void) {
      listeners.push(fn);
    },
    // Why sandboxOk: only a Claude Code known to enforce the sandbox settings gets the scripts.
    mathPython: (): MathPython | null => (mathPython && sandboxOk(claude) ? mathPython : null),

    install(): ToolsView {
      // Why pipefail: without it a failed download (offline) ends with 0.
      const [cmd, args] =
        engine.platform === 'win32'
          ? ['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', INSTALL.windows]]
          : ['/bin/bash', ['-c', `set -o pipefail; ${INSTALL.unix}`]];
      return startJob('install', cmd as string, args as string[], async (code) => {
        engine.addToPath(path.join(os.homedir(), '.local', 'bin'));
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

    async installPython(): Promise<ToolsView> {
      if (python.state !== 'noPackages' || !basePython)
        throw new KidError(python.state === 'ready' ? 'Python ist schon bereit.' : 'Zuerst Python installieren.');
      const requirements = await py.requirements();
      if (!requirements.length) throw new KidError('Kein Skill braucht Python-Pakete.');
      const stamp = stampFor(await requirementsHash(), python.version);
      return startJob(
        'python',
        '/bin/sh',
        ['-c', PYTHON_SETUP, 'sh', basePython, py.venv, ...requirements],
        async (code) => {
          if (code === 0)
            await fs
              .writeFile(path.join(py.venv, STAMP), stamp)
              .catch((e) => appLogger.warn('setup', 'python.stamp.notSaved', {}, e));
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

    async xcode(): Promise<ToolsView> {
      if (engine.platform !== 'darwin') throw new KidError('Das geht nur auf dem Mac.');
      await engine.run('xcode-select', ['--install'], CHECK_TIMEOUT_MS);
      return view();
    },

    openPythonDownload(): void {
      engine.openUrl(PYTHON_DOWNLOAD);
    },

    sendCode(code: string): ToolsView {
      const clean = String(code ?? '').trim();
      if (!running || job?.kind !== 'login') throw new KidError('Es läuft gerade keine Anmeldung.');
      if (!/^[\w\-#.~]{4,500}$/.test(clean))
        throw new KidError('Der Code sieht nicht richtig aus. Kopiere ihn nochmals von der Seite.');
      running.write(clean + '\n');
      return view();
    },

    // Why job.url: only the link Claude Code printed is opened, never one sent from the window.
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
