import type { ILogger, LogArea, LogFields, LogLevel } from '../../src/main/application/abstractions/ILogger.ts';

export type MemoryEntry = { level: LogLevel; area: LogArea; event: string; fields?: LogFields; error?: unknown };

export class MemoryLogger implements ILogger {
  readonly entries: MemoryEntry[] = [];

  debug(area: LogArea, event: string, fields?: LogFields): void {
    this.entries.push({ level: 'debug', area, event, fields });
  }

  info(area: LogArea, event: string, fields?: LogFields): void {
    this.entries.push({ level: 'info', area, event, fields });
  }

  warn(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.entries.push({ level: 'warn', area, event, fields, error });
  }

  error(area: LogArea, event: string, fields?: LogFields, error?: unknown): void {
    this.entries.push({ level: 'error', area, event, fields, error });
  }

  at(level: LogLevel): MemoryEntry[] {
    return this.entries.filter((e) => e.level === level);
  }
}

export const silentLogger: ILogger = { debug() {}, info() {}, warn() {}, error() {} };

export const errorsInto = (errors: string[]): ILogger => ({
  ...silentLogger,
  error: (area, event, fields) => {
    errors.push(`[${area}] ${event} ${JSON.stringify(fields ?? {})}`);
  },
});
