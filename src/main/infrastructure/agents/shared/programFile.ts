import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type ProgramFile = { command: string; folder: string };

const HOMEBREW_WRAPPERS = '.homebrew-command-wrappers';

export const executable = (file: string): boolean => {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
};

const holds = (folder: string, inner: string): boolean =>
  inner === folder || inner.startsWith(folder.endsWith(path.sep) ? folder : folder + path.sep);

// Why the parent of Homebrew's wrapper folder: the wrapper script starts the real program next to that folder.
function programFolder(command: string, home: string): string {
  const dir = path.dirname(command);
  const wrapped = path.basename(dir) === HOMEBREW_WRAPPERS;
  const folder = wrapped ? path.dirname(dir) : dir;
  // Why: the sandbox releases this folder for reading, so a program in a folder of the user must not open that folder.
  return holds(folder, home) || (!wrapped && holds(home, folder)) ? command : folder;
}

const userHome = (): string => fs.realpathSync(os.homedir());
const itself = (command: string): string | null => command;

export function programAt(
  file: string,
  realProgram: (command: string) => string | null = itself,
  home: string = userHome(),
): ProgramFile | null {
  const command = executable(file) ? realProgram(fs.realpathSync(file)) : null;
  return command ? { command, folder: programFolder(command, home) } : null;
}

export function findProgram(
  name: string,
  searchPath: string = process.env.PATH ?? '',
  home?: string,
  realProgram?: (command: string) => string | null,
): ProgramFile | null {
  for (const dir of searchPath.split(path.delimiter).filter((d) => path.isAbsolute(d))) {
    const found = programAt(path.join(dir, name), realProgram, home);
    if (found) return found;
  }
  return null;
}
