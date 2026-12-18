import fs from 'node:fs';
import path from 'node:path';

import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { configDir } from '../../persistence/location.ts';

// Why in the config folder: the login token lies in it, so no backup and no move of the data folder may copy it.
export const antigravityHome = (): string => path.join(configDir(), 'agents', 'antigravity');

export const LOGIN_TOKEN = path.join('.gemini', 'antigravity-cli', 'antigravity-oauth-token-unified');
// Why: with its login in a file, agy ignores LOGIN_TOKEN unless this empty file lies next to it.
export const LOGIN_MARKER = `${LOGIN_TOKEN}-session`;

// Why an own home: agy has no switch that keeps out the skills and MCP servers of the user's home.
export const antigravityEnv = (home: string): Record<string, string> => ({
  HOME: home,
  // Why: this home has no keychain, and macOS asks the user for one as soon as agy wants to store a login in it.
  AGY_CLI_FORCE_FILE_TOKEN_STORAGE: 'true',
});

// Why: up to 1.0.0-alpha.13 agy ran without the file setting and left no marker; without it that login would be lost.
export function markLogin(home: string, logger: ILogger): void {
  if (!fs.existsSync(path.join(home, LOGIN_TOKEN))) return;
  try {
    fs.writeFileSync(path.join(home, LOGIN_MARKER), '', { flag: 'wx', mode: 0o600 });
  } catch (e) {
    const { code } = e as NodeJS.ErrnoException;
    if (code !== 'EEXIST') logger.warn('antigravity', 'login.mark.failed', { code });
  }
}
