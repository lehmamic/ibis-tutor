import type { ILogger, LogArea, LogFields } from '../../application/abstractions/ILogger.ts';
import { consoleLogger } from './ConsoleLogger.ts';

// Why: modules built at import time need a logger before index.ts plugs in the file log (tests run without Electron).
export class SwitchableLogger implements ILogger {
  #target: ILogger;

  constructor(target: ILogger) {
    this.#target = target;
  }

  use(target: ILogger): void {
    this.#target = target;
  }

  debug(area: LogArea, event: string, fields?: LogFields): void {
    this.#target.debug(area, event, fields);
  }

  info(area: LogArea, event: string, fields?: LogFields): void {
    this.#target.info(area, event, fields);
  }

  warn(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.#target.warn(area, event, fields, error);
  }

  error(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.#target.error(area, event, fields, error);
  }
}

export const appLogger = new SwitchableLogger(consoleLogger);
