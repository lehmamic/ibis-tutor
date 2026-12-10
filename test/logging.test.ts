import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from './fakes/MemoryLogger.ts';
import { useTempIbisHome } from './helpers/tempIbisHome.ts';

await useTempIbisHome('ibis-logging-');
const { registerChannels } = await import('../src/main/presentation/compositionRoot.ts');
const { appLogger } = await import('../src/main/infrastructure/system/SwitchableLogger.ts');
const { PARENTS_NEEDED } = await import('../src/main/application/behaviors/AuthorizationBehavior.ts');

const channels = new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>();
registerChannels((channel, listener) => channels.set(channel, listener));
const call = (channel: string, ...args: unknown[]) => channels.get(channel)!({}, ...args);

test('the window reports its errors through window.ibis into the log, also as the kid', async () => {
  const logger = new MemoryLogger();
  appLogger.use(logger);
  const answer = await call('log:renderer', { kind: 'error', name: 'TypeError', message: 'boom', stack: 'at x' });
  assert.equal(answer, undefined);
  const [entry] = logger.at('error');
  assert.equal(entry.area, 'renderer');
  assert.equal(entry.event, 'renderer.error');
});

test('opening and saving the log are for the parents only', async () => {
  assert.deepEqual(await call('log:open'), { error: PARENTS_NEEDED });
  assert.deepEqual(await call('log:save'), { error: PARENTS_NEEDED });
});

test('a kid id without a digit from an old data folder is hidden in migration messages', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { kidFolderNames } = await import('../src/main/infrastructure/logging/kidFolders.ts');
  const { LogRedactor } = await import('../src/main/infrastructure/logging/LogRedactor.ts');
  const { toLogLine, toLogRecord } = await import('../src/main/infrastructure/logging/logEntry.ts');
  const legacy = fs.mkdtempSync(path.join(os.tmpdir(), 'ibis-legacy-'));
  fs.mkdirSync(path.join(legacy, 'kids', 'levin-mxgsiyob'), { recursive: true });
  const redactor = new LogRedactor({ home: '/Users/anna' }, 'install-key');
  redactor.rememberKids(await kidFolderNames([legacy]));
  const line = toLogLine(
    toLogRecord(
      {
        time: new Date(),
        level: 'error',
        area: 'migrations',
        event: 'migrations.failed',
        fields: { reason: 'v3 failed for levin-mxgsiyob: broken plan' },
      },
      redactor,
    ),
  );
  assert.doesNotMatch(line, /levin/);
  assert.match(line, new RegExp(redactor.pseudonym('levin-mxgsiyob')));
});
