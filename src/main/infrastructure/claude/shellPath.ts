import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// Why: an app started from the Finder or the Dock gets only /usr/bin:/bin:/usr/sbin:/sbin, so spawn('claude') fails.
export function fixPath(env: NodeJS.ProcessEnv = process.env): void {
  if (process.platform === 'win32') return;
  const parts = (env.PATH || '').split(':');
  const add = (list: string[]) => {
    for (const p of list) if (p && !parts.includes(p)) parts.push(p);
  };
  try {
    const shell = env.SHELL || '/bin/zsh';
    const out = execFileSync(shell, ['-ilc', 'printf "__PATH__%s__PATH__" "$PATH"'], {
      encoding: 'utf8',
      timeout: 5000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    add(/__PATH__(.*)__PATH__/.exec(out)?.[1]?.split(':') ?? []);
  } catch {
    // Why: without a login shell the install folders below still help.
  }
  const home = os.homedir();
  add([path.join(home, '.local/bin'), path.join(home, '.claude/local'), '/opt/homebrew/bin', '/usr/local/bin']);
  env.PATH = parts.filter(Boolean).join(':');
}
