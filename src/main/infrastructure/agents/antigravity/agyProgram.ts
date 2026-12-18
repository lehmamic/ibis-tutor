import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Why: --no-server exists only from this version on, and no older one was tested.
export const MIN_AGY_VERSION = '1.6.0';

export type AgyProgram = { command: string; folder: string };

const AGY_COMMAND = 'agy';
const HOMEBREW_WRAPPERS = '.homebrew-command-wrappers';

const executable = (file: string): boolean => {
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

export function findAgy(
  searchPath: string = process.env.PATH ?? '',
  home: string = fs.realpathSync(os.homedir()),
): AgyProgram | null {
  for (const dir of searchPath.split(path.delimiter).filter((d) => path.isAbsolute(d))) {
    const file = path.join(dir, AGY_COMMAND);
    if (!executable(file)) continue;
    const command = fs.realpathSync(file);
    return { command, folder: programFolder(command, home) };
  }
  return null;
}
