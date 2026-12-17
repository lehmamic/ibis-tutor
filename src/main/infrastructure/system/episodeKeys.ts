import { randomBytes, randomUUID } from 'node:crypto';

import type { IEpisodeKeys } from '../../application/abstractions/IEpisodeKeys.ts';

const TOKEN_BYTES = 24;

export const episodeKeys: IEpisodeKeys = {
  newId: () => randomUUID(),
  newToken: () => randomBytes(TOKEN_BYTES).toString('hex'),
};
