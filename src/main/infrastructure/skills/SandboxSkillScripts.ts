import { type ChildProcess, spawn as nodeSpawn, type SpawnOptions } from 'node:child_process';
import { constants as fsConstants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type {
  ISkillScripts,
  SkillScriptImage,
  SkillScriptOrder,
  SkillScriptResult,
} from '../../application/abstractions/ISkillScripts.ts';
import { SCRIPT_NAME, SKILL_NAME } from '../../application/abstractions/ISkillScripts.ts';
import { kidFolder } from '../persistence/storage.ts';
import type { MathPython } from '../setup/PythonSetup.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { tracedCallId } from '../system/toolTrace.ts';
import { CappedOutput } from './CappedOutput.ts';
import { profileArgs } from './sandboxProfile.ts';
import { realPath, scratchFolder } from './scratch.ts';
import { resolveScript, scriptRefused } from './scriptPath.ts';

export const SANDBOX_EXEC = '/usr/bin/sandbox-exec';
export const SCRIPT_TIME_LIMIT_MS = 60_000;
export const OUTPUT_LIMIT = 64 * 1024;
export const MAX_IMAGES = 6;
export const MAX_IMAGE_BASE64 = 5 * 1024 * 1024;
export const MAX_IMAGE_BYTES = (MAX_IMAGE_BASE64 / 4) * 3;
export const SETTLE_GRACE_MS = 1000;
export const NOT_AVAILABLE = 'Skill scripts are not available on this computer. Work without them.';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);

const IMAGE_TYPES: Record<string, { mimeType: SkillScriptImage['mimeType']; magic: Buffer }> = {
  '.png': { mimeType: 'image/png', magic: PNG_MAGIC },
  '.jpg': { mimeType: 'image/jpeg', magic: JPEG_MAGIC },
  '.jpeg': { mimeType: 'image/jpeg', magic: JPEG_MAGIC },
};

export type Spawn = (command: string, args: readonly string[], options: SpawnOptions) => ChildProcess;

export type SandboxSkillScriptsDeps = {
  python: () => MathPython | null;
  skillsRoot: () => string | null;
  platform?: NodeJS.Platform;
  timeLimitMs?: number;
  outputLimit?: number;
  spawn?: Spawn;
  logger?: ILogger;
};

const INVALID_NAME = 'invalid';

type FileStamp = Map<string, number>;

async function readPlainFile(file: string): Promise<Buffer | null> {
  // Why no links: a process left in the sandbox could swap a scratch file for a link to a file outside it.
  const handle = await fs.open(file, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW).catch(() => null);
  if (!handle) return null;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size === 0 || stat.size > MAX_IMAGE_BYTES) return null;
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

async function filesIn(dir: string): Promise<FileStamp> {
  const out: FileStamp = new Map();
  const walk = async (folder: string): Promise<void> => {
    // Why silent: a missing scratch folder holds no files.
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const file = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(file);
      else if (entry.isFile()) {
        // Why silent: another run of the same child may delete the file between readdir and lstat.
        const stat = await fs.lstat(file).catch(() => null);
        if (stat?.isFile()) out.set(file, stat.mtimeMs);
      }
    }
  };
  await walk(dir);
  return out;
}

export class SandboxSkillScripts implements ISkillScripts {
  readonly #deps: SandboxSkillScriptsDeps;
  readonly #spawn: Spawn;
  readonly #logger: ILogger;

  constructor(deps: SandboxSkillScriptsDeps) {
    this.#deps = deps;
    this.#spawn = deps.spawn ?? nodeSpawn;
    this.#logger = deps.logger ?? appLogger;
  }

  // Why only macOS: sandbox-exec is the only sandbox tested; Linux would need bubblewrap (ADR-029).
  available(): boolean {
    return (this.#deps.platform ?? process.platform) === 'darwin' && !!this.#deps.python() && !!this.#deps.skillsRoot();
  }

  scratch(kidId: string): string {
    return scratchFolder(kidFolder(kidId));
  }

  async run(order: SkillScriptOrder): Promise<SkillScriptResult> {
    const started = Date.now();
    const fields = () => ({
      correlationId: tracedCallId(),
      skill: SKILL_NAME.test(order.skill) ? order.skill : INVALID_NAME,
      script: SCRIPT_NAME.test(order.script) ? order.script : INVALID_NAME,
      args: order.args.length,
      durationMs: Date.now() - started,
    });
    try {
      const result = await this.#run(order);
      this.#logger[result.timedOut ? 'warn' : 'info']('ibis', 'script.finished', {
        ...fields(),
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        stdoutBytes: Buffer.byteLength(result.stdout),
        stderrBytes: Buffer.byteLength(result.stderr),
        files: result.files.length,
        images: result.images.length,
      });
      return result;
    } catch (e) {
      this.#logger.warn('ibis', 'script.failed', fields(), e);
      throw e;
    }
  }

  async #run(order: SkillScriptOrder): Promise<SkillScriptResult> {
    const python = this.#deps.python();
    const root = this.#deps.skillsRoot();
    if (!this.available() || !python || !root) throw new Error(NOT_AVAILABLE);
    if (order.args.some((a) => a.includes('\0'))) throw scriptRefused('an argument holds a NUL byte.');
    const { skill, script } = await resolveScript(root, order.skill, order.script);
    const kid = realPath(kidFolder(order.kidId));
    const scratch = this.scratch(order.kidId);
    await fs.mkdir(scratch, { recursive: true });
    const before = await filesIn(scratch);
    const venv = realPath(python.venv);
    const base = realPath(python.readable.find((p) => p !== python.venv) ?? python.venv);
    const args = [
      ...profileArgs({ SCRATCH: scratch, KID: kid, SKILL: skill, VENV: venv, BASE: base }),
      path.join(python.venv, 'bin', 'python3'),
      '-E',
      '-s',
      '-B',
      '-X',
      'utf8',
      script,
      ...order.args,
    ];
    const ran = await this.#start(args, kid, scratch);
    const files = await this.#changed(scratch, before);
    return { ...ran, files, images: await this.#images(files) };
  }

  #start(
    args: string[],
    cwd: string,
    scratch: string,
  ): Promise<Pick<SkillScriptResult, 'exitCode' | 'timedOut' | 'stdout' | 'stderr'>> {
    const limit = this.#deps.outputLimit ?? OUTPUT_LIMIT;
    const stdout = new CappedOutput(limit);
    const stderr = new CappedOutput(limit);
    const child = this.#spawn(SANDBOX_EXEC, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
      env: {
        PATH: '/usr/bin:/bin',
        HOME: scratch,
        TMPDIR: scratch,
        MPLCONFIGDIR: path.join(scratch, '.matplotlib'),
        XDG_CACHE_HOME: path.join(scratch, '.cache'),
      },
    });
    child.stdout?.on('data', (chunk: Buffer) => stdout.add(chunk));
    child.stderr?.on('data', (chunk: Buffer) => stderr.add(chunk));
    return new Promise((resolve, reject) => {
      let timedOut = false;
      let settled = false;
      let grace: NodeJS.Timeout | undefined;
      const killGroup = (): void => {
        try {
          // Why the whole process group: a script may start Python again (run_validation_suite.py).
          if (child.pid) process.kill(-child.pid, 'SIGKILL');
        } catch {
          // Why silent: the group is already gone (ESRCH).
        }
      };
      const settle = (code: number | null): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(grace);
        child.stdout?.destroy();
        child.stderr?.destroy();
        resolve({ exitCode: timedOut ? null : code, timedOut, stdout: stdout.text(), stderr: stderr.text() });
      };
      // Why a grace period: a process that left the group can hold the pipes open, so 'close' may never come.
      const settleSoon = (code: number | null): void => {
        grace ??= setTimeout(() => settle(code), SETTLE_GRACE_MS);
      };
      const timer = setTimeout(() => {
        timedOut = true;
        killGroup();
        child.kill('SIGKILL');
        settleSoon(null);
      }, this.#deps.timeLimitMs ?? SCRIPT_TIME_LIMIT_MS);
      child.on('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(grace);
        reject(e);
      });
      child.on('exit', (code) => {
        killGroup();
        settleSoon(code);
      });
      child.on('close', (code) => settle(code));
    });
  }

  async #changed(scratch: string, before: FileStamp): Promise<string[]> {
    const after = await filesIn(scratch);
    return [...after].filter(([file, mtime]) => before.get(file) !== mtime).map(([file]) => file);
  }

  async #images(files: string[]): Promise<SkillScriptImage[]> {
    const images: SkillScriptImage[] = [];
    for (const file of files) {
      const type = IMAGE_TYPES[path.extname(file).toLowerCase()];
      if (!type || images.length >= MAX_IMAGES) continue;
      const bytes = await readPlainFile(file);
      if (!bytes?.subarray(0, type.magic.length).equals(type.magic)) continue;
      images.push({ file, data: bytes.toString('base64'), mimeType: type.mimeType });
    }
    return images;
  }
}
