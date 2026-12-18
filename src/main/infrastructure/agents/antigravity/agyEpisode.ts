import fs from 'node:fs';
import path from 'node:path';

import type { AgentAccess } from '../../../application/abstractions/IAgent.ts';
import type { ILogger } from '../../../application/abstractions/ILogger.ts';
import { realPath } from '../../skills/scratch.ts';
import { AGENT_NAME, agentFile, agySettings, agyTools, appServerConfig, PLUGIN } from './agyArgs.ts';
import { LOGIN_SESSION, LOGIN_TOKEN } from './antigravityHome.ts';

export const EPISODE_PREFIX = 'ibis-tutor-agy-';
const OWNER = new RegExp(`^${EPISODE_PREFIX}(\\d+)-`);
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
  for (const file of [LOGIN_TOKEN, LOGIN_SESSION]) {
    const link = path.join(episode.home, file);
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(path.join(loginHome, file), link);
  }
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
  const folder = realPath(fs.mkdtempSync(path.join(order.tmp, `${EPISODE_PREFIX}${process.pid}-`)));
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

const REMOVE_RETRIES = 3;

export const removeEpisode = (folder: string, logger: ILogger): Promise<void> =>
  fs.promises
    .rm(folder, { recursive: true, force: true, maxRetries: REMOVE_RETRIES })
    .catch((e: unknown) => logger.warn('antigravity', 'episode.remove.failed', {}, e));

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};

// Why: a crash of the app leaves the folder with the transcript behind; the next call clears it.
export async function sweepEpisodes(tmp: string, logger: ILogger): Promise<void> {
  // Why silent: a temp folder that cannot be listed holds nothing to clear.
  const names = await fs.promises.readdir(tmp).catch(() => [] as string[]);
  const left = names.filter((name) => {
    const pid = Number(OWNER.exec(name)?.[1]);
    return pid > 0 && !alive(pid);
  });
  await Promise.all(left.map((name) => removeEpisode(path.join(tmp, name), logger)));
}
