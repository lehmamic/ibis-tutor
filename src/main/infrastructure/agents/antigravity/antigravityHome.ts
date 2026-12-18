import fs from 'node:fs/promises';
import path from 'node:path';

import { configDir } from '../../persistence/location.ts';

const OWNER_ONLY = 0o700;

// Why in the config folder: the login token lies in it, so no backup and no move of the data folder may copy it.
export const antigravityHome = (): string => path.join(configDir(), 'agents', 'antigravity');

export const LOGIN_TOKEN = path.join('.gemini', 'antigravity-cli', 'antigravity-oauth-token-unified');
export const LOGIN_SESSION = path.join('.gemini', 'antigravity-unified-session');

// Why an own home: agy has no switch that keeps out the skills and MCP servers of the user's home.
export const antigravityEnv = (home: string): Record<string, string> => ({ HOME: home });

export async function makeAntigravityHome(home: string): Promise<void> {
  await fs.mkdir(home, { recursive: true, mode: OWNER_ONLY });
  // Why again: mkdir leaves the rights of a folder that is already there.
  await fs.chmod(home, OWNER_ONLY);
}
