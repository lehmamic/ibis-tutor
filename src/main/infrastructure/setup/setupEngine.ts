import type { Programs } from '../agents/programs.ts';

export type Running = { write(text: string): void; kill(): void };

export type JobListener = {
  output(text: string): void;
  exit(code: number | null, missing: boolean): void | Promise<void>;
};

export interface ToolsEngine extends Programs {
  start(cmd: string, args: string[], on: JobListener, env?: Record<string, string>): Running;
  openUrl(url: string): void;
  openTerminal(command: string): Promise<void>;
  addToPath(folder: string): void;
}
