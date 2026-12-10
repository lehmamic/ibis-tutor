export type LogLevelView = 'debug' | 'info' | 'warn' | 'error';

export type LogFieldValue = string | number | boolean | null;

export type LogErrorView = { name: string; message: string; code?: string; stack?: string };

export type LogEntryView = {
  key: string;
  t: string;
  level: LogLevelView;
  area: string;
  event: string;
  fields: Record<string, LogFieldValue>;
  error?: LogErrorView;
  durationMs?: number;
  group?: string;
};

export type LogFilter = {
  levels?: LogLevelView[];
  areas?: string[];
  since?: string;
  until?: string;
  text?: string;
  group?: string;
};

export type LogPageRequest = LogFilter & { before?: string; after?: string; limit?: number; live?: boolean };

export type LogGroupView = { id: string; count: number; firstT: string; lastT: string; durationMs: number };

export type LogPage = {
  entries: LogEntryView[];
  total: number;
  hasMore: boolean;
  areas: string[];
  group?: LogGroupView;
};
