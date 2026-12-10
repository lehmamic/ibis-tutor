import assert from 'node:assert/strict';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor, FakeLocks, RecordingEventLog } from '../../../../test/fakes/goals.ts';
import { errorsInto } from '../../../../test/fakes/MemoryLogger.ts';
import type { IUnitOfWorkParticipant } from '../abstractions/IUnitOfWork.ts';
import { defineCommand } from '../abstractions/Mediator.ts';
import { kidId } from '../schemas.ts';
import { AfterCommitQueue } from './AfterCommitQueue.ts';
import { UnitOfWorkBehavior } from './UnitOfWorkBehavior.ts';

const Change = defineCommand()('Change', z.object({ kidId }));

class Saving implements IUnitOfWorkParticipant {
  fail = false;
  events: { type: string }[] = [];
  readonly order: string[];

  constructor(order: string[]) {
    this.order = order;
  }

  begin(): void {}

  pendingEvents(): { type: string }[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  async commit(): Promise<void> {
    if (this.fail) throw new Error('disk full');
    this.order.push('saved');
  }

  end(): void {}
}

function world() {
  const order: string[] = [];
  const errors: string[] = [];
  const saving = new Saving(order);
  const queue = new AfterCommitQueue(errorsInto(errors));
  const behavior = new UnitOfWorkBehavior(
    new FakeLocks(),
    [saving, queue],
    new RecordingEventLog(order),
    new FakeActor(),
    { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
    [],
    queue,
  );
  const send = (handler: () => Promise<void>) => behavior.handle(Change, { kidId: 'kim' }, handler);
  return { order, errors, saving, queue, send };
}

test('a step queued in a command runs only after the save', async () => {
  const w = world();
  await w.send(async () => {
    await w.queue.run('kim', () => {
      w.order.push('told');
    });
    w.order.push('handled');
  });
  assert.deepEqual(w.order, ['handled', 'saved', 'told']);
});

test('a step queued in a command runs only after the events are written', async () => {
  const w = world();
  w.saving.events = [{ type: 'Happened' }];
  await w.send(() => w.queue.run('kim', () => void w.order.push('told')));
  assert.deepEqual(w.order, ['saved', 'events', 'told']);
});

test('a step never runs when the handler or the save throws', async () => {
  const w = world();
  const tell = () => w.queue.run('kim', () => void w.order.push('told'));
  await assert.rejects(
    w.send(async () => {
      await tell();
      throw new Error('refused');
    }),
    /refused/,
  );
  w.saving.fail = true;
  await assert.rejects(w.send(tell), /disk full/);
  w.saving.fail = false;
  await w.send(async () => {});
  assert.deepEqual(w.order, ['saved']);
});

test('a step outside a unit of work runs at once, and a failing step is only logged', async () => {
  const w = world();
  await w.queue.run('kim', () => void w.order.push('told'));
  assert.deepEqual(w.order, ['told']);
  await w.send(() =>
    w.queue.run('kim', () => {
      throw new Error('panel gone');
    }),
  );
  assert.deepEqual(w.order, ['told', 'saved']);
  assert.equal(w.errors.length, 1);
});
