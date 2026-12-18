import path from 'node:path';

import { type Command, inSandbox } from '../shared/appSandbox.ts';
import type { ProgramFile } from '../shared/programFile.ts';

export type CodexFolders = { episode: string; login: string };

export type ConfineCodex = (program: ProgramFile, folders: CodexFolders, args: string[]) => Command;

const TOOL_HOST = 'codex-code-mode-host';

// Why the child's folder and the skill store are missing: the app reads for Codex (readFileTool.ts).
// Why the tool host: Codex starts it for every tool call, and a Codex in the user's folders releases only its own file.
export const sandboxedCodex: ConfineCodex = (program, { episode, login }, args) =>
  inSandbox(
    program,
    [
      { name: 'EPISODE', path: episode, kind: 'folder', writable: true },
      { name: 'LOGIN', path: login, kind: 'folder', writable: true },
      { name: 'TOOL_HOST', path: path.join(path.dirname(program.command), TOOL_HOST), kind: 'file', runs: true },
    ],
    args,
  );

export const codexSandboxFor = (platform: NodeJS.Platform = process.platform): ConfineCodex | null =>
  platform === 'darwin' ? sandboxedCodex : null;
