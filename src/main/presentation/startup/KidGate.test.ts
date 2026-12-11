import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MemoryLogger } from '../../../../test/fakes/MemoryLogger.ts';
import { KidGate } from './KidGate.ts';

const later = () => {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

test('a request for a kid waits for the list of kids and for that kid only', async () => {
  const gate = new KidGate(new MemoryLogger());
  const order: string[] = [];
  const list = later();
  const kim = later();
  const all = gate.prepareAll(
    list.promise.then(() => ['kim', 'ana']),
    (kidId) =>
      (kidId === 'kim' ? kim.promise.then(() => order.push('kim prepared')) : Promise.resolve()).then(() => {}),
  );
  const forKim = gate.ready('kim').then(() => order.push('kim request'));
  const forAna = gate.ready('ana').then(() => order.push('ana request'));
  await Promise.resolve();
  assert.deepEqual(order, []);
  list.resolve();
  await forAna;
  assert.deepEqual(order, ['ana request']);
  kim.resolve();
  await Promise.all([forKim, all]);
  assert.deepEqual(order, ['ana request', 'kim prepared', 'kim request']);
});

test('a request without a kid or for an unknown kid passes once the kids are listed', async () => {
  const gate = new KidGate(new MemoryLogger());
  await gate.ready(undefined);
  await gate.prepareAll(Promise.resolve(['kim']), async () => {});
  await gate.ready('nobody');
});

test('a failed preparation or a failed list is logged and does not block forever', async () => {
  const logger = new MemoryLogger();
  const gate = new KidGate(logger);
  await gate.prepareAll(Promise.resolve(['kim']), () => Promise.reject(new Error('disk')));
  await gate.ready('kim');
  await gate.prepareAll(Promise.reject(new Error('folder')), async () => {});
  await gate.ready('kim');
  assert.deepEqual(
    logger.at('error').map((e) => [e.area, e.event, e.fields]),
    [
      ['startup', 'kid.prepare.failed', { kid: 'kim' }],
      ['startup', 'kids.list.failed', {}],
    ],
  );
});
