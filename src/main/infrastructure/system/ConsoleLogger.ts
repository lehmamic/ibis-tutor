// ConsoleLogger.ts – The log of the main process. Debug lines only with IBIS_DEBUG=1.
import type { ILogger } from "../../application/abstractions/ILogger.ts";

export const consoleLogger: ILogger = {
  debug: (message) => {
    if (process.env.IBIS_DEBUG) console.debug(message);
  },
  error: (message, error) => console.error(message, error),
};
