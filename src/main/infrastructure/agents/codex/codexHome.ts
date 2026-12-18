import path from 'node:path';

import { configDir } from '../../persistence/location.ts';

// Why in the config folder: the login lies in it, so no backup and no move of the data folder may copy it.
// Why one lasting home and not one per call: a refresh token counts once, and Codex guards it with a lock file here.
export const codexHome = (): string => path.join(configDir(), 'agents', 'codex');

export const codexEnv = (home: string): Record<string, string> => ({ CODEX_HOME: home });
