import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import type { PythonTool } from '../../../shared/views/setup.ts';
import { NO_PACKAGES_NEEDED, ONLY_ON_THE_MAC, PYTHON_FIRST, PYTHON_READY } from '../../application/setup/messages.ts';
import { KidError } from '../../domain/KidError.ts';
import { CHECK_TIMEOUT_MS } from '../agents/programs.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import type { ToolsEngine } from './setupEngine.ts';
import type { SetupJobs } from './SetupJobs.ts';

export const PYTHON_DOWNLOAD = 'https://www.python.org/downloads/macos/';

// Why: fixed paths, because the app does not see the PATH of the Terminal.
const PYTHON_CANDIDATES = [
  '/opt/homebrew/bin/python3',
  '/usr/local/bin/python3',
  '/Library/Frameworks/Python.framework/Versions/Current/bin/python3',
  '/usr/bin/python3',
];
const MIN_PYTHON = [3, 9];
// Why sys.base_prefix: the sandbox must be allowed to read and start the Python the venv was made from.
const ABOUT_PYTHON = "import sys; print('%d.%d.%d' % sys.version_info[:3]); print(sys.base_prefix)";
// Why the Python version is in the stamp: after python3 moves to a new version, the venv starts but finds no packages.
const STAMP = 'ibis-ready.txt';
const stampFor = (hash: string, version: string) => `${hash} ${version.split('.').slice(0, 2).join('.')}`;

export function pythonVersionOk(version: string): boolean {
  const [a, b] = version.split('.').map(Number);
  return a > MIN_PYTHON[0] || (a === MIN_PYTHON[0] && b >= MIN_PYTHON[1]);
}

const PYTHON_SETUP = [
  'py="$1"; venv="$2"; shift 2',
  'for r do set -- "$@" -r "$r"; shift; done',
  'set -e',
  '"$py" -m venv --clear "$venv"',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check --upgrade pip',
  '"$venv/bin/python3" -m pip install --disable-pip-version-check "$@"',
].join('\n');

export type PythonOptions = { venv: string; requirements: () => Promise<string[]> };
export type MathPython = { venv: string; readable: string[] };
type Found = { tool: PythonTool; base: string | null; math: MathPython | null };

const found = (tool: PythonTool, base: string | null = null, math: MathPython | null = null): Found => ({
  tool,
  base,
  math,
});

export type PythonSetupDeps = {
  engine: ToolsEngine;
  jobs: SetupJobs;
  options: PythonOptions;
  recheck: () => Promise<unknown>;
  fake?: string;
};

export class PythonSetup {
  readonly #deps: PythonSetupDeps;
  #found: Found = found({ state: 'checking' });

  constructor(deps: PythonSetupDeps) {
    this.#deps = deps;
  }

  get tool(): PythonTool {
    return this.#found.tool;
  }

  get mathPython(): MathPython | null {
    return this.#found.math;
  }

  // Why all at once at the end: a job or an install that starts during a check still sees the old, complete state.
  async check(): Promise<void> {
    this.#found = await this.#find();
  }

  async install(): Promise<void> {
    const { jobs, options, recheck } = this.#deps;
    const { tool, base } = this.#found;
    if (tool.state !== 'noPackages' || !base) throw new KidError(tool.state === 'ready' ? PYTHON_READY : PYTHON_FIRST);
    const requirements = await options.requirements();
    if (!requirements.length) throw new KidError(NO_PACKAGES_NEEDED);
    const stamp = stampFor(await this.#requirementsHash(), tool.version);
    jobs.start({
      kind: 'python',
      command: { cmd: '/bin/sh', args: ['-c', PYTHON_SETUP, 'sh', base, options.venv, ...requirements] },
      done: async (code) => {
        if (code === 0)
          await fs
            .writeFile(path.join(options.venv, STAMP), stamp)
            .catch((e) => appLogger.warn('setup', 'python.stamp.notSaved', {}, e));
        await recheck();
        if (this.tool.state === 'ready') return { ok: true };
        return { ok: false, error: code === 0 ? 'pythonNotStarting' : 'installFailed' };
      },
    });
  }

  async xcode(): Promise<void> {
    const { engine } = this.#deps;
    if (engine.platform !== 'darwin') throw new KidError(ONLY_ON_THE_MAC);
    await engine.run('xcode-select', ['--install'], CHECK_TIMEOUT_MS);
  }

  openDownload(): void {
    this.#deps.engine.openUrl(PYTHON_DOWNLOAD);
  }

  async #requirementsHash(): Promise<string> {
    const hash = createHash('sha256');
    // Why by skill name, not by full path: the copy moves with the data folder, the packages stay the same.
    const files = (await this.#deps.options.requirements()).map((file) => ({
      file,
      key: path.relative(path.resolve(file, '../../..'), file),
    }));
    // Why silent: a missing requirements file counts as empty, so the hash changes and Python is set up again.
    for (const { file, key } of files.sort((a, b) => a.key.localeCompare(b.key)))
      hash.update(key + '\0' + (await fs.readFile(file, 'utf8').catch(() => '')) + '\0');
    return hash.digest('hex');
  }

  #faked(): Found | null {
    const { engine, fake } = this.#deps;
    if (fake === 'missing') return found({ state: 'missing', xcode: engine.platform === 'darwin' });
    if (fake === 'noPackages' || fake === 'ready') return found({ state: fake, version: '3.9.6' });
    return null;
  }

  async #find(): Promise<Found> {
    const { engine, options } = this.#deps;
    const faked = this.#faked();
    if (faked) return faked;
    // Why: the scripts run only in the macOS sandbox (ADR-029).
    if (engine.platform !== 'darwin') return found({ state: 'unsupported' });
    if (!(await options.requirements()).length) return found({ state: 'unsupported' });
    const venv = await engine.run(path.join(options.venv, 'bin', 'python3'), ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
    const [venvVersion, basePrefix] = venv.out.trim().split('\n');
    // Why silent: no stamp means Python is not set up yet.
    const stamp = venv.code === 0 ? await fs.readFile(path.join(options.venv, STAMP), 'utf8').catch(() => null) : null;
    if (venv.code === 0 && stamp !== null && stamp.trim() === stampFor(await this.#requirementsHash(), venvVersion)) {
      return found({ state: 'ready', version: venvVersion }, null, {
        venv: options.venv,
        readable: [options.venv, basePrefix].filter(Boolean),
      });
    }
    const xcode = (await engine.run('xcode-select', ['-p'], CHECK_TIMEOUT_MS)).code === 0;
    for (const candidate of PYTHON_CANDIDATES) {
      // Why: without the command line tools, Apple's /usr/bin/python3 opens an install window.
      if (candidate === '/usr/bin/python3' && !xcode) continue;
      const r = await engine.run(candidate, ['-c', ABOUT_PYTHON], CHECK_TIMEOUT_MS);
      const version = r.code === 0 ? r.out.trim().split('\n')[0] : '';
      if (version && pythonVersionOk(version))
        return found({ state: 'noPackages', version, update: venv.code === 0 && stamp !== null }, candidate);
    }
    return found({ state: 'missing', xcode: !xcode });
  }
}
