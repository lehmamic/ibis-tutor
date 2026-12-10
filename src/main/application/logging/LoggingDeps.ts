import type { IAppLifecycle } from '../abstractions/IAppLifecycle.ts';
import type { IClock } from '../abstractions/IClock.ts';
import type { IFileOpener } from '../abstractions/IFiles.ts';
import type { ILogFiles } from '../abstractions/ILogFiles.ts';
import type { ILogger } from '../abstractions/ILogger.ts';

export type LoggingDeps = {
  logger: ILogger;
  logs: ILogFiles;
  app: IAppLifecycle;
  opener: IFileOpener;
  clock: IClock;
};
