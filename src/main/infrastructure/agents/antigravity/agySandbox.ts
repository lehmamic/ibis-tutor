import { type Command, inSandbox, type Released } from '../shared/appSandbox.ts';
import type { AgyProgram } from './agyProgram.ts';

export type SandboxFolders = { episode: string; login: string; store?: string; kid?: string };

export type Confine = (program: AgyProgram, folders: SandboxFolders, args: string[]) => Command;

const folder = (name: string, path: string | undefined): Released[] => (path ? [{ name, path, kind: 'folder' }] : []);

export const sandboxed: Confine = (program, { episode, login, store, kid }, args) =>
  inSandbox(
    program,
    [
      { name: 'LOGIN', path: login, kind: 'file' },
      { name: 'EPISODE', path: episode, kind: 'folder', writable: true },
      ...folder('STORE', store),
      ...folder('KID', kid),
    ],
    args,
  );

export const sandboxFor = (platform: NodeJS.Platform = process.platform): Confine | null =>
  platform === 'darwin' ? sandboxed : null;
