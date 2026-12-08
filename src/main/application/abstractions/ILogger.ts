// ILogger.ts – The log of the main process.
export interface ILogger {
  debug(message: string): void;
  error(message: string, error: unknown): void;
}
