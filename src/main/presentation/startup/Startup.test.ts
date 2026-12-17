import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';
import { KidGate } from './KidGate.ts';
import { Startup, type StartupDeps, type StartupHousekeeping } from './Startup.ts';

type Options = {
  missing?: boolean;
  kids?: string[];
  failing?: string[];
  pathReady?: Promise<unknown>;
  migration?: Awaited<ReturnType<StartupHousekeeping['migrate']>>;
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const later = () => {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

function startup(options: Options = {}) {
  const order: string[] = [];
  const logger = new MemoryLogger();
  const failing = new Set(options.failing ?? []);
  const step =
    <T>(name: string, value: T) =>
    (...args: unknown[]): Promise<T> => {
      order.push([name, ...args.filter((a) => typeof a === 'string')].join(' '));
      return failing.has(name) ? Promise.reject(new Error(`${name} failed`)) : Promise.resolve(value);
    };
  const app: Mediator = {
    send: (type, input) => step(type.name, null)(...Object.values(input as object).map(String)) as never,
  };
  const housekeeping: StartupHousekeeping = {
    dataFolderMissing: () => options.missing ?? false,
    kidFolderNames: step('kidFolderNames', ['old-kid']),
    rememberKids: (ids) => order.push(`remember ${ids.join(',')}`),
    migrate: step('migrate', options.migration ?? { from: 1, to: 2, ran: ['v2'] }),
    makeHome: step('makeHome', undefined),
    loadSettings: step('loadSettings', undefined),
    applyTheme: () => order.push('applyTheme'),
    installPlugin: step('installPlugin', { rewritten: true }),
    listKids: step('listKids', options.kids ?? ['kim']),
    removeLeftoverTemp: step('removeLeftoverTemp', 0),
    toJournal: step('toJournal', 0),
    setPathReady: () => order.push('setPathReady'),
    checkClaude: step('checkClaude', undefined),
    startUpdates: () => order.push('startUpdates'),
  };
  const deps: StartupDeps = {
    app,
    housekeeping,
    kidGate: new KidGate(logger),
    jobs: {
      resumeJobs: async (notify) => {
        order.push('resumeJobs');
        notify('kim', 'job-1', { kind: 'material', outcome: 'done' });
        return 1;
      },
      approveWaiting: async () => {
        order.push('approveWaiting');
        return 0;
      },
    },
    window: {
      openWindow: () => order.push('openWindow'),
      news: (area) => order.push(`news ${area}`),
      jobEnded: (note, notice) => order.push(`jobEnded ${note.jobId} ${note.outcome} ${notice.title}`),
    },
    jobNotice: (end) => ({ title: `notice ${end.kind}`, body: '' }),
    timeline: { mark: (event, fields) => order.push(`mark ${event}${fields?.step ? ` ${String(fields.step)}` : ''}`) },
    logger,
  };
  const run = () => new Startup(deps).run('/app', options.pathReady ?? Promise.resolve());
  return { run, order, logger };
}

test('only what the first page reads runs before the window, the kids and jobs follow behind it', async () => {
  const { run, order } = startup();
  await run();
  await settle();
  const window = order.indexOf('openWindow');
  assert.deepEqual(order.slice(0, window), [
    'setPathReady',
    'kidFolderNames',
    'remember old-kid',
    'migrate',
    'mark startup.step migrations',
    'makeHome',
    'loadSettings',
    'mark startup.step settings',
    'applyTheme',
    'installPlugin /app',
    'mark startup.step plugin',
    'mark plugin.installed',
    'listKids',
  ]);
  assert.ok(order.indexOf('resumeJobs') > order.indexOf('mark startup.step kids'));
  assert.ok(order.includes('startUpdates'));
  assert.ok(order.includes('jobEnded job-1 done notice material'));
  assert.ok(order.includes('approveWaiting'));
});

test('a kid is prepared in order: temp files, appointments, both recovered practices, journal', async () => {
  const { run, order } = startup({ kids: ['kim'] });
  await run();
  await settle();
  assert.deepEqual(
    order.filter((entry) => /^(removeLeftoverTemp|SyncAppointments|FinishPractice|toJournal) kim/.test(entry)),
    [
      'removeLeftoverTemp kim',
      'SyncAppointments kim',
      'FinishPractice kim ibis true',
      'FinishPractice kim alone true',
      'toJournal kim',
    ],
  );
});

test('one failing step of a kid does not stop the others and is logged', async () => {
  const { run, order, logger } = startup({ failing: ['SyncAppointments', 'removeLeftoverTemp'] });
  await run();
  await settle();
  assert.ok(order.includes('FinishPractice kim alone true'));
  assert.ok(order.includes('toJournal kim'));
  const failed = logger.entries.filter((e) => e.event === 'startup.step.failed').map((e) => [e.level, e.fields?.step]);
  assert.deepEqual(failed, [
    ['warn', 'removeLeftoverTemp'],
    ['error', 'syncAppointments'],
  ]);
});

test('a missing data folder opens the window and touches no files', async () => {
  const { run, order, logger } = startup({ missing: true });
  await run();
  await settle();
  assert.deepEqual(order, ['setPathReady', 'openWindow', 'mark window.created']);
  assert.ok(logger.entries.some((e) => e.event === 'dataFolder.missing'));
});

test('a failing migration is logged and the start goes on', async () => {
  const { run, order, logger } = startup({ failing: ['migrate'] });
  await run();
  assert.ok(order.includes('openWindow'));
  assert.ok(logger.entries.some((e) => e.event === 'startup.step.failed' && e.fields?.step === 'migrations'));
});

test('a migration report with a failure is logged as an error', async () => {
  const { run, logger } = startup({ migration: { from: 1, to: 1, ran: [], failed: { error: 'disk full' } } });
  await run();
  const entry = logger.entries.find((e) => e.event === 'migrations.failed');
  assert.equal(entry?.level, 'error');
  assert.equal(entry?.fields?.reason, 'disk full');
});

test('the Claude check and the job resume wait for the PATH', async () => {
  const path = later();
  const { run, order } = startup({ pathReady: path.promise });
  await run();
  await settle();
  assert.ok(!order.includes('checkClaude'));
  assert.ok(!order.includes('resumeJobs'));
  path.resolve();
  await settle();
  assert.ok(order.includes('checkClaude'));
  assert.ok(order.includes('resumeJobs'));
});
