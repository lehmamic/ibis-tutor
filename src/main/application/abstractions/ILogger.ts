export interface ILogger {
  debug(message: string): void;
  error(message: string, error: unknown): void;
}
