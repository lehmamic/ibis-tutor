import { execFile } from 'node:child_process';

import { findOnPath } from '../setup/findOnPath.ts';

export type RunResult = { code: number | null; out: string; err: string; missing: boolean };

export interface Programs {
  readonly platform: NodeJS.Platform;
  run(cmd: string, args: string[], timeoutMs: number, env?: Record<string, string>): Promise<RunResult>;
  which(name: string): string | undefined;
}

export const CHECK_TIMEOUT_MS = 15_000;

export const programs: Programs = {
  platform: process.platform,

  run(cmd, args, timeoutMs, env) {
    return new Promise((resolve) => {
      const options = { timeout: timeoutMs, env: { ...process.env, ...env }, encoding: 'utf8' } as const;
      const child = execFile(cmd, args, options, (error, out, err) => {
        const code = error ? error.code : 0;
        resolve({ code: typeof code === 'number' ? code : null, out, err, missing: String(code) === 'ENOENT' });
      });
      // Why: a check never answers a question, so a program that asks one must see the end of its input.
      child.stdin?.on('error', () => {});
      child.stdin?.end();
    });
  },

  which: (name) => findOnPath(name),
};
