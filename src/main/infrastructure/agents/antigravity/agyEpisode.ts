import fs from 'node:fs';
import path from 'node:path';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import { realPath } from '../../skills/scratch.ts';
import { episodeFolders } from '../shared/episodeFolders.ts';
import { AGENT_NAME, agentFile, agySettings, agyTools, appServerConfig, PLUGIN } from './agyArgs.ts';
import { LOGIN_MARKER, LOGIN_TOKEN } from './antigravityHome.ts';

export const EPISODE_PREFIX = 'ibis-tutor-agy-';
const FOLDERS = episodeFolders(EPISODE_PREFIX, 'antigravity');
const PRIVATE = { mode: 0o600 };

export type EpisodeOrder = {
  instructions: string;
  access: AgentAccess;
  folder: string;
  withSchema: boolean;
  loginHome: string;
  tmp: string;
};

export type AgyEpisode = {
  folder: string;
  home: string;
  workspace: string;
  settings: string;
  tmp: string;
  empty: string;
};

const write = (file: string, text: string): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, PRIVATE);
};

function fill(episode: AgyEpisode, { instructions, access, folder, withSchema, loginHome }: EpisodeOrder): void {
  for (const dir of [episode.tmp, episode.empty]) fs.mkdirSync(dir);
  const link = path.join(episode.home, LOGIN_TOKEN);
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(path.join(loginHome, LOGIN_TOKEN), link);
  write(path.join(episode.home, LOGIN_MARKER), '');
  const plugin = path.join(episode.workspace, '.agents', 'plugins', PLUGIN);
  write(path.join(plugin, 'plugin.json'), JSON.stringify({ name: PLUGIN, version: '1.0.0', description: 'Ibis' }));
  if (access.appTools) write(path.join(plugin, 'mcp_config.json'), JSON.stringify(appServerConfig(access.appTools)));
  write(
    path.join(plugin, 'agents', `${AGENT_NAME}.md`),
    agentFile(instructions, agyTools(access, withSchema), access, folder),
  );
  const unreadable = [episode.workspace, episode.settings, episode.home, realPath(path.join(loginHome, LOGIN_TOKEN))];
  write(episode.settings, JSON.stringify(agySettings(access, unreadable)));
}

// Why a home of its own per call: agy keeps transcripts, prompts and caches in its home; they go with the folder.
export function openEpisode(order: EpisodeOrder): AgyEpisode {
  const folder = FOLDERS.make(order.tmp);
  const at = (name: string) => path.join(folder, name);
  const episode: AgyEpisode = {
    folder,
    home: at('home'),
    workspace: at('workspace'),
    settings: at('settings.json'),
    tmp: at('tmp'),
    empty: at('empty'),
  };
  try {
    fill(episode, order);
    return episode;
  } catch (e) {
    fs.rmSync(folder, { recursive: true, force: true });
    throw e;
  }
}

export const removeEpisode = FOLDERS.remove;
export const sweepEpisodes = FOLDERS.sweep;
