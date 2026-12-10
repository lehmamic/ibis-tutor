import fs from 'node:fs';
import path from 'node:path';

const WINDOWS_ENDINGS = ['.exe', '.cmd', '.bat', ''];

export function findOnPath(
  name: string,
  searchPath: string | undefined = process.env.PATH,
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const endings = platform === 'win32' ? WINDOWS_ENDINGS : [''];
  for (const folder of (searchPath ?? '').split(path.delimiter).filter(Boolean)) {
    for (const ending of endings) {
      const file = path.join(folder, name + ending);
      if (isProgram(file, platform)) return file;
    }
  }
  return undefined;
}

function isProgram(file: string, platform: NodeJS.Platform): boolean {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (platform !== 'win32') fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    // Why silent: a missing or locked entry only means "not here", the search goes on.
    return false;
  }
}
