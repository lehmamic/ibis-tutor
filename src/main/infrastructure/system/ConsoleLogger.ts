import os from 'node:os';

import type { ILogger, LogArea, LogFields, LogLevel } from '../../application/abstractions/ILogger.ts';
import { toConsoleText, toLogRecord } from '../logging/logEntry.ts';
import { LogRedactor } from '../logging/LogRedactor.ts';

const redactor = new LogRedactor({ home: os.homedir() });

const write = (level: LogLevel, area: LogArea, event: string, fields?: LogFields, error?: unknown) => {
  if ((level === 'debug' || level === 'info') && !process.env.IBIS_DEBUG) return;
  const text = toConsoleText(toLogRecord({ time: new Date(), level, area, event, fields, error }, redactor));
  if (level === 'error') console.error(text);
  else if (level === 'warn') console.warn(text);
  else console.log(text);
};

export const consoleLogger: ILogger = {
  debug: (area, event, fields) => write('debug', area, event, fields),
  info: (area, event, fields) => write('info', area, event, fields),
  warn: (area, event, fields, error) => write('warn', area, event, fields, error),
  error: (area, event, fields, error) => write('error', area, event, fields, error),
};
