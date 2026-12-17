import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const SHELL_TIMEOUT_MS = 5000;
const PRINT_PATH = 'printf "__PATH__%s__PATH__" "$PATH"';
const PATH_ANSWER = /__PATH__(.*)__PATH__/;

export type LoginShell = (shell: string) => Promise<string>;

// Why the own timer and SIGKILL: an interactive shell may ignore SIGTERM, and a helper it starts in the background can
// keep stdout open after the shell ended, so 'close' alone might never come.
export function readLoginShell(shell: string, timeoutMs = SHELL_TIMEOUT_MS): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(shell, ['-ilc', PRINT_PATH], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    let settled = false;
    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.stdout.destroy();
      finish();
    };
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      settle(() => reject(new Error('login shell timeout')));
    }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      out += chunk;
      if (PATH_ANSWER.test(out)) settle(() => resolve(out));
    });
    child.on('error', (e) => settle(() => reject(e)));
    child.on('close', (_code, signal) =>
      settle(() => (signal ? reject(new Error(`login shell ${signal}`)) : resolve(out))),
    );
  });
}

export function mergePath(current: string, shellOutput: string, home: string): string {
  const parts = current.split(':');
  const add = (list: string[]) => {
    for (const p of list) if (p && !parts.includes(p)) parts.push(p);
  };
  add(PATH_ANSWER.exec(shellOutput)?.[1]?.split(':') ?? []);
  add([path.join(home, '.local/bin'), path.join(home, '.claude/local'), '/opt/homebrew/bin', '/usr/local/bin']);
  return parts.filter(Boolean).join(':');
}

// Why: an app started from the Finder or the Dock gets only /usr/bin:/bin:/usr/sbin:/sbin, so spawn('claude') fails.
export async function fixPath(
  env: NodeJS.ProcessEnv = process.env,
  loginShell: LoginShell = readLoginShell,
): Promise<{ fromShell: boolean }> {
  if (process.platform === 'win32') return { fromShell: false };
  // Why silent: without a login shell the usual install folders still help; the caller logs fromShell.
  const output = await loginShell(env.SHELL || '/bin/zsh').catch(() => '');
  env.PATH = mergePath(env.PATH || '', output, os.homedir());
  return { fromShell: output.includes('__PATH__') };
}

const ignore = (): void => {};
let pathReady: Promise<void> = Promise.resolve();
export function setPathReady(ready: Promise<unknown>): void {
  pathReady = ready.then(ignore, ignore);
}

export function whenPathReady(): Promise<void> {
  return pathReady;
}
