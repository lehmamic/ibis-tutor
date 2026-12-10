import type { ILogger } from '../../application/abstractions/ILogger.ts';

export const consoleLogger: ILogger = {
  debug: (message) => {
    if (process.env.IBIS_DEBUG) console.debug(message);
  },
  error: (message, error) => console.error(message, error),
};
