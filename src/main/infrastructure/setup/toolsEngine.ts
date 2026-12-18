import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shell } from 'electron';

import { programs } from '../agents/programs.ts';
import { openHttpsLink } from '../electron/externalLinks.ts';
import type { Running, ToolsEngine } from './setupEngine.ts';

export function toolsEngine(): ToolsEngine {
  return {
    ...programs,

    start(cmd, args, on, env): Running {
      let over = false;
      const end = (code: number | null, missing: boolean) => {
        if (!over) {
          over = true;
          void on.exit(code, missing);
        }
      };
      // Why detached (own process group): «Abbrechen» stops the whole pipeline (curl | bash), not only bash.
      const child = spawn(cmd, args, {
        env: { ...process.env, ...env },
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
      });
      child.stdout.on('data', (d) => on.output(String(d)));
      child.stderr.on('data', (d) => on.output(String(d)));
      child.on('error', (e: NodeJS.ErrnoException) => end(null, e.code === 'ENOENT'));
      child.on('close', (code) => end(code, false));
      // Why: writing after the end must not crash the app.
      child.stdin.on('error', () => {});
      return {
        write: (text) => {
          if (!over) child.stdin.write(text);
        },
        kill: () => {
          over = true;
          try {
            if (child.pid && process.platform !== 'win32') process.kill(-child.pid);
            else child.kill();
          } catch {
            // Why: the process may have ended already; then there is nothing to stop.
          }
        },
      };
    },

    openUrl(url) {
      void openHttpsLink(url);
    },

    // Why a .command file: it runs in the Terminal app without the permission to control the Terminal.
    async openTerminal(command) {
      const file = path.join(os.tmpdir(), 'ibis-tutor-einrichten.command');
      const script = `#!/bin/zsh -l\n# Ibis Tutor: Werkzeuge einrichten\n${command}\necho\necho "Fertig. Du kannst dieses Fenster schliessen und in Ibis Tutor auf «Erneut prüfen» klicken."\n`;
      await fs.writeFile(file, script, { mode: 0o755 });
      await fs.chmod(file, 0o755);
      const problem = await shell.openPath(file);
      if (problem) throw new Error(problem);
    },

    // Why at the front: the "claude" just installed there wins over an older one elsewhere in the PATH.
    addToPath(folder) {
      const sep = process.platform === 'win32' ? ';' : ':';
      const parts = (process.env.PATH || '').split(sep).filter((p) => p && p !== folder);
      process.env.PATH = [folder, ...parts].join(sep);
    },
  };
}
