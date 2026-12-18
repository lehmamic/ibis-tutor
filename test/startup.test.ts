import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { MemoryLogger } from './fakes/MemoryLogger.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-startup-');
const root = await import('../src/main/presentation/compositionRoot.ts');
const storage = await import('../src/main/infrastructure/persistence/storage.ts');
const { appLogger } = await import('../src/main/infrastructure/system/SwitchableLogger.ts');
const { IbisSessions } = await import('../src/main/infrastructure/ibis/IbisSessions.ts');
const { setPathReady } = await import('../src/main/infrastructure/system/shellPath.ts');
type Shell = Parameters<typeof root.plugIn>[0]['shell'];
type Engine = Parameters<typeof root.plugIn>[0]['toolsEngine'];

const KID = 'kim-startup1';
await storage.writeKidFile(KID, 'profile.json', {
  id: KID,
  nickname: 'Kim',
  avatar: '🦉',
  age: 11,
  grade: '',
  about: '',
  maxMinutes: 40,
  freeDays: [],
  stars: 0,
  streak: 0,
  lastDay: null,
  badges: [],
  created: '2026-01-01',
});

test('the window opens before the kids are prepared and the Claude check waits for the PATH', async () => {
  const logger = new MemoryLogger();
  appLogger.use(logger);
  const order: string[] = [];
  const channels = new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>();
  root.registerChannels((channel, listener) => channels.set(channel, listener));
  let kidAnswer: Promise<unknown> = Promise.resolve();
  const kidsPrepared = () => logger.entries.some((e) => e.event === 'startup.step' && e.fields?.step === 'kids');
  let preparedBeforeAnswer = false;
  const shell = {
    news() {},
    send() {},
    openWindow() {
      order.push('window');
      kidAnswer = channels.get('plan:view')!({}, KID).then(() => (preparedBeforeAnswer = kidsPrepared()));
    },
    version: () => '9.9.9',
    applyTheme() {},
    restart() {},
    openVoiceSettings: async () => true,
    pickFolder: async () => null,
    saveFileAs: async () => null,
    open() {},
    print: async () => Buffer.from(''),
    captureWindow: async () => null,
    osVersion: () => '',
    copyImage: async () => {},
    copyText: async () => {},
    openIssue: async () => {},
    openWebPage: async () => {},
    showFolder() {},
    showLogViewer() {},
    jobEnded() {},
  } satisfies Shell;
  const engine = {
    platform: 'darwin',
    async run(cmd: string) {
      order.push(`check ${cmd}`);
      return { code: null, out: '', err: '', missing: true };
    },
    start: () => ({ write() {}, kill() {} }),
    openUrl() {},
    openTerminal: async () => {},
    addToPath() {},
    which: () => undefined,
  } as unknown as Engine;
  root.plugIn({ shell, toolsEngine: engine, updateEngine: () => ({ engine: {} as never, available: false }) });

  let pathIsReady: () => void = () => {};
  const pathReady = new Promise<void>((resolve) => (pathIsReady = resolve));
  await root.startApp(path.resolve(import.meta.dirname, '..'), pathReady);
  assert.equal(order[0], 'window');
  await kidAnswer;
  assert.ok(preparedBeforeAnswer, 'the kid request waited for the kid to be prepared');
  assert.ok(!order.some((o) => o.startsWith('check')), 'no Claude check before the PATH is ready');

  pathIsReady();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(order.some((o) => o.startsWith('check')));
  const marks = logger.entries.filter((e) => e.area === 'startup').map((e) => e.event);
  for (const mark of ['startup.step', 'skills.installed', 'window.created']) assert.ok(marks.includes(mark), mark);
  assert.ok(logger.entries.every((e) => e.area !== 'startup' || typeof e.fields?.msSinceStart === 'number'));
  root.stopApp();
});

test('an Ibis talk starts only after the PATH is ready', async () => {
  let pathIsReady: () => void = () => {};
  setPathReady(new Promise<void>((resolve) => (pathIsReady = resolve)));
  const sessions = new IbisSessions(
    root.ibisTools,
    { push() {}, openPage() {}, recheckAgent() {} },
    (await import('./helpers/conversationPorts.ts')).fileConversationPorts(),
    new (await import('./fakes/FakeAgent.ts')).FakeAgent(),
  );
  try {
    let hostReady = false;
    const host = sessions.host(KID).then((h) => ((hostReady = true), h));
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(hostReady, false, 'no talk host before the PATH is ready');
    pathIsReady();
    await host;
    assert.ok(hostReady);
  } finally {
    sessions.stopAll();
    setPathReady(Promise.resolve());
  }
});
