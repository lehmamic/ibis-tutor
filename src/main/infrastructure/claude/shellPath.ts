// shellPath.ts – Find "claude" when the app was started from the Finder.
//
// In the terminal, PATH lists all folders with programs (also ~/.local/bin, where Claude Code lives).
// An app started from the Finder or the Dock only gets a short PATH (/usr/bin:/bin:/usr/sbin:/sbin),
// so spawn("claude") would fail. Here we ask the login shell for its PATH once at start and
// also add the usual install folders. On Windows nothing changes.

import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

// Adds the folders of the user's login shell and the usual install folders to PATH.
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
    /* no login shell, the folders below still help */
  }
  const home = os.homedir();
  add([path.join(home, '.local/bin'), path.join(home, '.claude/local'), '/opt/homebrew/bin', '/usr/local/bin']);
  env.PATH = parts.filter(Boolean).join(':');
}
