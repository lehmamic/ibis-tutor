import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-feedback-');
const config = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-feedback-config-'));
process.env.IBIS_CONFIG_DIR = config;
const root = await import('../src/main/presentation/compositionRoot.ts');
const { PARENTS_NEEDED } = await import('../src/main/application/behaviors/AuthorizationBehavior.ts');
type Shell = Parameters<typeof root.plugIn>[0]['shell'];

const opened: string[] = [];
const news: string[] = [];
const shell: Shell = {
  news: (area) => news.push(area),
  jobEnded() {},
  send() {},
  openWindow() {},
  version: () => '1.2.3',
  applyTheme() {},
  restart() {},
  openVoiceSettings: async () => true,
  pickFolder: async () => null,
  saveFileAs: async () => null,
  open() {},
  print: async () => Buffer.from(''),
  captureWindow: async () => Buffer.from('png'),
  osVersion: () => '15.2',
  copyImage: async () => {},
  copyText: async () => {},
  openWebPage: async () => {},
  openIssue: async (url) => {
    opened.push(url);
  },
  showFolder() {},
  showLogViewer() {},
};
root.plugIn({
  shell,
  toolsEngine: { platform: 'darwin' } as never,
  updateEngine: () => ({ engine: {} as never, available: false }),
});

const channels = new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>();
root.registerChannels((channel, listener) => channels.set(channel, listener));
const call = (channel: string, ...args: unknown[]) => channels.get(channel)!({}, ...args);

const text = { kind: 'idea', title: 'Mehr Farben', description: 'Bitte', steps: '', actual: '', expected: '' };
const choices = { screenshot: true, log: false, details: ['app', 'page'] };

test('a kid hands feedback to the parents, who see it and open it on GitHub', async () => {
  const preview = (await call('feedback:prepare', 'plan')) as { source: { captureId: string } };
  assert.deepEqual(await call('feedback:send', { ...preview.source, text, choices }), { error: PARENTS_NEEDED });
  const { feedbackId } = (await call('feedback:submit', { ...preview.source, text, choices })) as {
    feedbackId: string;
  };
  assert.deepEqual(news, ['feedback']);
  assert.ok((await fs.readdir(path.join(config, 'feedback'))).includes(feedbackId));
  assert.deepEqual(await call('feedback:drafts'), { error: PARENTS_NEEDED });

  await call('parents:setPassword', 'geheim');
  assert.equal(await call('parents:login', 'geheim'), true);
  const drafts = (await call('feedback:drafts')) as { id: string }[];
  assert.deepEqual(
    drafts.map((d) => d.id),
    [feedbackId],
  );
  const sent = (await call('feedback:send', { feedbackId, text, choices })) as { clipboard: string };
  assert.equal(sent.clipboard, 'image');
  const url = new URL(opened[0]);
  assert.equal(url.searchParams.get('template'), 'feedback-idea.yml');
  assert.equal(url.searchParams.get('details'), '- App version: 1.2.3\n- App page: plan');
  assert.deepEqual(await call('feedback:drafts'), []);
});
