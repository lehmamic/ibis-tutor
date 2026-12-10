// toolsEngine.ts – Starts the real programs for tools.ts: "claude", the installer, the Terminal app.
// tools.ts has the rules; this file only does the work (the tests use a fake engine instead).

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shell } from 'electron';

import type { Running, RunResult, ToolsEngine } from './tools.ts';

export function toolsEngine(): ToolsEngine {
  return {
    platform: process.platform,

    run(cmd, args, timeoutMs) {
      return new Promise<RunResult>((resolve) => {
        execFile(cmd, args, { timeout: timeoutMs, env: process.env, encoding: 'utf8' }, (error, out, err) => {
          const missing = (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
          const code = !error
            ? 0
            : typeof (error as { code?: unknown }).code === 'number'
              ? (error as { code: number }).code
              : null;
          resolve({ code, out: String(out ?? ''), err: String(err ?? ''), missing });
        });
      });
    },

    start(cmd, args, on): Running {
      let over = false;
      const end = (code: number | null, missing: boolean) => {
        if (!over) {
          over = true;
          void on.exit(code, missing);
        }
      };
      // Its own process group: «Abbrechen» stops the whole pipeline (curl | bash), not only bash.
      const child = spawn(cmd, args, {
        env: process.env,
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: process.platform !== 'win32',
      });
      child.stdout.on('data', (d) => on.output(String(d)));
      child.stderr.on('data', (d) => on.output(String(d)));
      child.on('error', (e: NodeJS.ErrnoException) => end(null, e.code === 'ENOENT'));
      child.on('close', (code) => end(code, false));
      child.stdin.on('error', () => {}); // writing after the end must not crash the app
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
            /* already gone */
          }
        },
      };
    },

    openUrl(url) {
      if (url.startsWith('https://')) void shell.openExternal(url);
    },

    // A .command file opens in the Terminal app and runs there (no permission to control the Terminal needed).
    async openTerminal(command) {
      const file = path.join(os.tmpdir(), 'ibis-tutor-claude.command');
      const script = `#!/bin/zsh -l\n# Ibis Tutor: Claude Code einrichten\n${command}\necho\necho "Fertig. Du kannst dieses Fenster schliessen und in Ibis Tutor auf «Erneut prüfen» klicken."\n`;
      await fs.writeFile(file, script, { mode: 0o755 });
      await fs.chmod(file, 0o755);
      const problem = await shell.openPath(file);
      if (problem) throw new Error(problem);
    },

    // At the front: the "claude" just installed there wins over an older one elsewhere in the PATH.
    addToPath(folder) {
      const sep = process.platform === 'win32' ? ';' : ':';
      const parts = (process.env.PATH || '').split(sep).filter((p) => p && p !== folder);
      process.env.PATH = [folder, ...parts].join(sep);
    },
  };
}
