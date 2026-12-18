import path from 'node:path';

import { configDir } from '../../persistence/location.ts';

// Why outside the data folder: that folder may be moved to iCloud and is backed up, and the login must not be.
export const antigravityHome = (): string => path.join(configDir(), 'agents', 'antigravity');

export const LOGIN_TOKEN = path.join('.gemini', 'antigravity-cli', 'antigravity-oauth-token-unified');
export const LOGIN_SESSION = path.join('.gemini', 'antigravity-unified-session');
