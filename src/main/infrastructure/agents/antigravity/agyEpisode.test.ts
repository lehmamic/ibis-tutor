import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../../test/fakes/MemoryLogger.ts';
import { EPISODE_PREFIX, openEpisode, removeEpisode, sweepEpisodes } from './agyEpisode.ts';
import { LOGIN_MARKER, LOGIN_TOKEN } from './antigravityHome.ts';

const unixOnly = { skip: process.platform === 'win32' };
const tempFolder = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-episode-')));
const APP_TOOLS = { url: 'http://127.0.0.1:7/mcp', token: 'secret' };

function open(access = {}) {
  const loginHome = tempFolder();
  fs.mkdirSync(path.dirname(path.join(loginHome, LOGIN_TOKEN)), { recursive: true });
  fs.writeFileSync(path.join(loginHome, LOGIN_TOKEN), 'made-up');
  const tmp = tempFolder();
  const order = { instructions: 'Be Ibis.', access, folder: '/kids/kim', withSchema: false, loginHome, tmp };
  return { episode: openEpisode(order), loginHome, tmp };
}

const pluginFile = (workspace: string, name: string) => path.join(workspace, '.agents', 'plugins', 'ibis', name);

test('the episode is private to the user and links the login instead of copying it', unixOnly, () => {
  const { episode, loginHome } = open({ appTools: APP_TOOLS });
  assert.equal(fs.statSync(episode.folder).mode & 0o777, 0o700);
  const server = pluginFile(episode.workspace, 'mcp_config.json');
  assert.equal(fs.statSync(server).mode & 0o777, 0o600);
  assert.match(fs.readFileSync(server, 'utf8'), /Bearer secret/);
  assert.equal(fs.readlinkSync(path.join(episode.home, LOGIN_TOKEN)), path.join(loginHome, LOGIN_TOKEN));
  assert.equal(fs.readFileSync(path.join(episode.home, LOGIN_MARKER), 'utf8'), '');
});

test('without app tools there is no server file', unixOnly, () => {
  const { episode } = open();
  assert.ok(!fs.existsSync(pluginFile(episode.workspace, 'mcp_config.json')));
  assert.match(fs.readFileSync(pluginFile(episode.workspace, 'agents/ibis-tutor.md'), 'utf8'), /Be Ibis\./);
});

test('removing the episode keeps the login', unixOnly, async () => {
  const { episode, loginHome, tmp } = open();
  await removeEpisode(episode.folder, new MemoryLogger());
  assert.deepEqual(fs.readdirSync(tmp), []);
  assert.equal(fs.readFileSync(path.join(loginHome, LOGIN_TOKEN), 'utf8'), 'made-up');
});

test('the sweep removes only episodes of processes that are gone', unixOnly, async () => {
  const tmp = tempFolder();
  const gone = spawnSync('/bin/sh', ['-c', 'exit 0']).pid;
  const kept = [`${EPISODE_PREFIX}${process.pid}-a`, 'ibis-tutor-math', `${EPISODE_PREFIX}x`];
  for (const name of [...kept, `${EPISODE_PREFIX}${gone}-b`]) fs.mkdirSync(path.join(tmp, name));
  await sweepEpisodes(tmp, new MemoryLogger());
  assert.deepEqual(fs.readdirSync(tmp).sort(), kept.sort());
});
