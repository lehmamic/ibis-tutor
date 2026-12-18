import { type Command, inSandbox } from '../shared/appSandbox.ts';
import type { ProgramFile } from '../shared/programFile.ts';

export type CodexFolders = { episode: string; login: string };

export type ConfineCodex = (program: ProgramFile, folders: CodexFolders, args: string[]) => Command;

// Why the child's folder and the skill store are missing: the app reads for Codex (readFileTool.ts).
export const sandboxedCodex: ConfineCodex = (program, { episode, login }, args) =>
  inSandbox(
    program,
    [
      { name: 'EPISODE', path: episode, kind: 'folder', writable: true },
      { name: 'LOGIN', path: login, kind: 'folder', writable: true },
    ],
    args,
  );

export const codexSandboxFor = (platform: NodeJS.Platform = process.platform): ConfineCodex | null =>
  platform === 'darwin' ? sandboxedCodex : null;
