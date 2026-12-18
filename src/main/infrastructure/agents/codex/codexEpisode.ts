import fs from 'node:fs';
import path from 'node:path';

import { episodeFolders } from '../shared/episodeFolders.ts';

export const CODEX_EPISODE_PREFIX = 'ibis-tutor-codex-';
const FOLDERS = episodeFolders(CODEX_EPISODE_PREFIX, 'codex');

export type CodexEpisode = { folder: string; home: string; tmp: string; state: string; empty: string };

export function openCodexEpisode(tmp: string): CodexEpisode {
  const folder = FOLDERS.make(tmp);
  const at = (name: string) => path.join(folder, name);
  const episode = { folder, home: at('home'), tmp: at('tmp'), state: at('state'), empty: at('empty') };
  for (const dir of [episode.home, episode.tmp, episode.state, episode.empty]) fs.mkdirSync(dir);
  return episode;
}

export const removeCodexEpisode = FOLDERS.remove;
export const sweepCodexEpisodes = FOLDERS.sweep;
