import fs from 'node:fs';
import path from 'node:path';

import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { realPath } from '../../skills/scratch.ts';
import type { LoggedAgent } from './agentCallLog.ts';

const REMOVE_RETRIES = 3;

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

export type EpisodeFolders = {
  make(tmp: string): string;
  remove(folder: string, logger: ILogger): Promise<void>;
  sweep(tmp: string, logger: ILogger): Promise<void>;
};

export function episodeFolders(prefix: string, area: LoggedAgent['agent']): EpisodeFolders {
  const owner = new RegExp(`^${prefix}(\\d+)-`);
  const remove = (folder: string, logger: ILogger): Promise<void> =>
    fs.promises
      .rm(folder, { recursive: true, force: true, maxRetries: REMOVE_RETRIES })
      .catch((e: unknown) => logger.warn(area, 'episode.remove.failed', {}, e));
  return {
    make: (tmp) => realPath(fs.mkdtempSync(path.join(tmp, `${prefix}${process.pid}-`))),
    remove,
    // Why: a crash of the app leaves the folder with the transcript behind; the next call clears it.
    async sweep(tmp, logger) {
      // Why silent: a temp folder that cannot be listed holds nothing to clear.
      const names = await fs.promises.readdir(tmp).catch(() => [] as string[]);
      const left = names.filter((name) => {
        const pid = Number(owner.exec(name)?.[1]);
        return pid > 0 && !alive(pid);
      });
      await Promise.all(left.map((name) => remove(path.join(tmp, name), logger)));
    },
  };
}
