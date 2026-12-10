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
