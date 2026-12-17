import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Why: the sandbox compares real paths (/var/folders/… is really /private/var/folders/…), so links are resolved first.
export const realPath = (p: string): string => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

// Why outside the data folder: a script never writes into the kid's files or the plugin.
export const scratchFolder = (workingFolder: string): string =>
  path.join(realPath(os.tmpdir()), 'ibis-tutor-math', path.basename(workingFolder));
