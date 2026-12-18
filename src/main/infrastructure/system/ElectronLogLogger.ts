import path from 'node:path';

import log from 'electron-log/main';

import type { ILogger, LogArea, LogFields, LogLevel } from '../../application/abstractions/ILogger.ts';
import { recordOfTransport, toConsoleText, toLogLine, toLogRecord } from '../logging/logEntry.ts';
import { archiveLog, LOG_FILE, MAX_LOG_BYTES } from '../logging/logFiles.ts';
import type { LogRedactor } from '../logging/LogRedactor.ts';

export type ElectronLogOptions = { folder: string; debug: boolean; redactor: LogRedactor };

export class ElectronLogLogger implements ILogger {
  readonly #redactor: LogRedactor;
  readonly #debug: boolean;

  constructor(options: ElectronLogOptions) {
    this.#redactor = options.redactor;
    this.#debug = options.debug;
    const level = options.debug ? 'debug' : 'info';
    const file = log.transports.file;
    file.level = level;
    file.maxSize = MAX_LOG_BYTES;
    file.resolvePathFn = () => path.join(options.folder, LOG_FILE);
    file.format = ({ data, level }) => [toLogLine(recordOfTransport(data, level, this.#redactor))];
    file.archiveLogFn = (oldFile) => {
      try {
        archiveLog(oldFile.toString());
      } catch {
        // Why: when the files cannot be shifted, start the file anew instead of growing without end.
        oldFile.clear();
      }
    };
    log.transports.console.level = level;
    log.transports.console.format = ({ data, level }) => [
      toConsoleText(recordOfTransport(data, level, this.#redactor)),
    ];
    // Why: the window reports its errors through window.ibis only (preload bridge), never through electron-log's IPC.
    log.transports.ipc.level = false;
    log.transports.remote.level = false;
  }

  catchCrashes(): void {
    log.errorHandler.startCatching({
      showDialog: false,
      onError: ({ error, errorName }) => {
        this.error(
          'crash',
          errorName.includes('rejection') ? 'main.unhandledRejection' : 'main.uncaughtException',
          {},
          error,
        );
        return false;
      },
    });
  }

  debug(area: LogArea, event: string, fields?: LogFields): void {
    if (this.#debug) this.#write('debug', area, event, fields);
  }

  info(area: LogArea, event: string, fields?: LogFields): void {
    this.#write('info', area, event, fields);
  }

  warn(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.#write('warn', area, event, fields, error);
  }

  error(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.#write('error', area, event, fields, error);
  }

  #write(level: LogLevel, area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    log[level](toLogRecord({ time: new Date(), level, area, event, fields, error }, this.#redactor));
  }
}
