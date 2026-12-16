import type { LogEntryView } from '../../../shared/views/log.ts';

export type StoredLogEntry = Omit<LogEntryView, 'durationMs' | 'group'>;

export interface ILogFiles {
  folder(): string;
  exportTo(file: string): Promise<void>;
  excerpt(now: Date): Promise<string>;
  records(): Promise<StoredLogEntry[]>;
  excerptOf(keys: string[], now: Date): Promise<string>;
}
