import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

import { z } from 'zod';

import { FakeActor, FakeLocks, RecordingEventLog } from '../../../../test/fakes/goals.ts';
import { errorsInto } from '../../../../test/fakes/MemoryLogger.ts';
import { KidError } from '../../domain/KidError.ts';
import type { IDomainEventHandler } from '../abstractions/IDomainEventHandler.ts';
import type { ILockManager } from '../abstractions/ILockManager.ts';
import type { IUnitOfWorkParticipant } from '../abstractions/IUnitOfWork.ts';
import { type AnyRequestType, defineCommand, defineQuery } from '../abstractions/Mediator.ts';
import { kidId, text } from '../schemas.ts';
import { MAX_HANDLER_ROUNDS, UnitOfWorkBehavior } from './UnitOfWorkBehavior.ts';

// Why here: IBIS_HOME must be set before storage.ts is loaded.
process.env.IBIS_HOME = await fs.mkdtemp(path.join(os.tmpdir(), 'ibis-behaviors-'));

const storage = await import('../../infrastructure/persistence/storage.ts');

const { StorageLockManager } = await import('../../infrastructure/persistence/StorageLockManager.ts');

const Change = defineCommand()('Change', z.object({ kidId, title: text(5) }));

const Look = defineQuery<string>()('Look', z.object({ kidId }));

const WithTopics = defineCommand()('WithTopics', z.object({ kidId }), { contentLock: () => true });

const EndPractice = defineCommand()('EndPractice', z.object({ kidId }), { ibisNews: true });

const Drive = defineCommand()('Drive', z.object({ kidId }), { unitOfWork: false });

const done = async (input: unknown) => input;

const fail = (error: unknown) => async () => {
  throw error;
};

const silentLogger = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };

class RecordingParticipant implements IUnitOfWorkParticipant {
  readonly order: string[];
  events: { type: string }[] = [{ type: 'Happened' }];

  constructor(order: string[]) {
    this.order = order;
  }

  begin(kidId: string) {
    this.order.push('begin ' + kidId);
  }

  pendingEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  async commit(kidId: string) {
    this.order.push('save ' + kidId);
  }

  end(kidId: string) {
    this.order.push('end ' + kidId);
  }
}

function unitOfWork<L extends ILockManager = FakeLocks>(locks: L = new FakeLocks() as unknown as L) {
  const order: string[] = [];
  const actor = new FakeActor();
  const log = new RecordingEventLog(order);
  const participant = new RecordingParticipant(order);
  return {
    behavior: new UnitOfWorkBehavior(locks, [participant], log, actor, silentLogger),
    order,
    actor,
    log,
    participant,
    locks,
  };
}

const NOA_BLOCKED_AFTER_MS = 1000;

const step =
  (order: string[], name: string, ms = 0) =>
  async (input: unknown) => {
    order.push(name + ' start');
    await new Promise((r) => setTimeout(r, ms));
    order.push(name + ' end');
    return input;
  };

class RaisingParticipant extends RecordingParticipant {
  raise(type: string) {
    this.events.push({ type });
  }
}

function withEventHandlers(eventHandlers: IDomainEventHandler[], participant = new RaisingParticipant([])) {
  participant.events = [];
  const log = new RecordingEventLog(participant.order);
  const errors: string[] = [];
  const logger = errorsInto(errors);
  const behavior = new UnitOfWorkBehavior(new FakeLocks(), [participant], log, new FakeActor(), logger, eventHandlers);
  return { behavior, participant, log, errors, order: participant.order };
}

test('UnitOfWork saves after the handler and only then writes the events', async () => {
  const { behavior, order, log } = unitOfWork();
  await behavior.handle(Change, { kidId: 'kim' }, step(order, 'handler'));
  assert.deepEqual(order, ['begin kim', 'handler start', 'handler end', 'save kim', 'events', 'end kim']);
  assert.deepEqual(log.written, [{ kidId: 'kim', events: [{ type: 'Happened' }] }]);
});

test('UnitOfWork: a failed command saves nothing and tells nothing', async () => {
  const { behavior, order, log } = unitOfWork();
  await assert.rejects(behavior.handle(Change, { kidId: 'kim' }, fail(new KidError('Nein.'))), /Nein/);
  assert.deepEqual(order, ['begin kim', 'end kim']);
  assert.deepEqual(log.written, []);
});

test("UnitOfWork: Ibis' own changes are saved but are no news for Ibis", async () => {
  const { behavior, order, log, actor } = unitOfWork();
  actor.actor = 'ibis';
  await behavior.handle(Change, { kidId: 'kim' }, done);
  assert.deepEqual(order, ['begin kim', 'save kim', 'end kim']);
  assert.deepEqual(log.written, []);
});

test('UnitOfWork: a practice Ibis ends is news for the next talk', async () => {
  const { behavior, log, actor } = unitOfWork();
  actor.actor = 'ibis';
  await behavior.handle(EndPractice, { kidId: 'kim' }, done);
  assert.deepEqual(
    log.written.flatMap((w) => w.events.map((e) => e.type)),
    ['Happened'],
  );
});

test('UnitOfWork: commands of one kid run one after the other, two kids at the same time; queries take no lock', async () => {
  const { behavior, order, locks } = unitOfWork();
  let noaFinished!: () => void;
  const noaHasFinished = new Promise<void>((resolve) => (noaFinished = resolve));
  const kimWaitsForNoaOrGivesUp = async (input: unknown) => {
    order.push('kim-1 start');
    await Promise.race([noaHasFinished, new Promise((r) => setTimeout(r, NOA_BLOCKED_AFTER_MS))]);
    order.push('kim-1 end');
    return input;
  };
  const noa = async (input: unknown) => {
    await step(order, 'noa')(input);
    noaFinished();
    return input;
  };
  await Promise.all([
    behavior.handle(Change, { kidId: 'kim' }, kimWaitsForNoaOrGivesUp),
    behavior.handle(Change, { kidId: 'kim' }, step(order, 'kim-2')),
    behavior.handle(Change, { kidId: 'noa' }, noa),
  ]);
  const at = (name: string) => order.indexOf(name);
  assert.ok(at('kim-1 end') < at('kim-2 start'), 'the second command of a kid waits for the first');
  assert.ok(at('noa end') < at('kim-1 end'), 'another kid does not wait');
  const taken = locks.taken.length;
  await behavior.handle(Look, { kidId: 'kim' }, done);
  assert.equal(locks.taken.length, taken);
});

test('UnitOfWork: a request that only drives Ibis takes no lock, and a command sent inside it still locks', async () => {
  const { behavior, order, locks } = unitOfWork();
  await behavior.handle(Drive, { kidId: 'kim' }, async () => {
    assert.equal(locks.taken.length, 0, 'no lock while Ibis works');
    return behavior.handle(Change, { kidId: 'kim' }, step(order, 'inner'));
  });
  assert.equal(locks.taken.length, 1, 'the inner command takes its lock');
  assert.ok(order.includes('save kim'), 'the inner command saves');
});

test('UnitOfWork takes the content lock before the plan lock when the command makes topics', async () => {
  const { behavior, locks } = unitOfWork();
  await behavior.handle(WithTopics, { kidId: 'kim' }, done);
  assert.deepEqual(locks.taken, ['kim/content', 'kim/plan']);
});

test('UnitOfWork waits for old code that holds the plan lock of storage.ts by hand', async () => {
  const { behavior, order } = unitOfWork(new StorageLockManager());
  const legacy = storage.locked(storage.planLock('kim-legacy'), () => step(order, 'legacy', 20)(undefined));
  await Promise.all([legacy, behavior.handle(Change, { kidId: 'kim-legacy' }, step(order, 'command'))]);
  assert.ok(order.indexOf('legacy end') < order.indexOf('command start'));
});

test('UnitOfWork with storage locks: content before plan, as storage.ts requires', async () => {
  const { behavior, order } = unitOfWork(new StorageLockManager());
  const content = storage.locked(storage.practiceLock('kim-order'), () => step(order, 'content', 20)(undefined));
  await Promise.all([
    content,
    behavior.handle(WithTopics as AnyRequestType, { kidId: 'kim-order' }, step(order, 'command')),
  ]);
  assert.ok(order.indexOf('content end') < order.indexOf('command start'));
});

test('UnitOfWork runs the event handlers of each event before it saves, and writes their events too', async () => {
  const participant = new RaisingParticipant([]);
  const followed: string[] = [];
  const { behavior, order, log } = withEventHandlers(
    [
      {
        type: 'TopicMerged',
        handle: async () => {
          followed.push('goals');
          participant.order.push('handle');
          participant.raise('GoalsFollowed');
        },
      },
      {
        type: 'Other',
        handle: async () => {
          followed.push('never');
        },
      },
    ],
    participant,
  );
  await behavior.handle(Change, { kidId: 'kim' }, async (input) => {
    participant.raise('TopicMerged');
    return input;
  });
  assert.deepEqual(followed, ['goals']);
  assert.deepEqual(order, ['begin kim', 'handle', 'save kim', 'events', 'end kim']);
  assert.deepEqual(
    log.written[0].events.map((e) => e.type),
    ['TopicMerged', 'GoalsFollowed'],
  );
});

test('UnitOfWork: an event handler that throws saves nothing and tells nothing', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers(
    [
      {
        type: 'TopicMerged',
        handle: async () => {
          throw new Error('boom');
        },
      },
    ],
    participant,
  );
  await assert.rejects(
    behavior.handle(Change, { kidId: 'kim' }, async (input) => {
      participant.raise('TopicMerged');
      return input;
    }),
    /boom/,
  );
  assert.deepEqual(order, ['begin kim', 'end kim']);
  assert.deepEqual(log.written, []);
});

test('UnitOfWork stops event handlers that raise events again and again', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, log } = withEventHandlers(
    [{ type: 'Ping', handle: async () => participant.raise('Ping') }],
    participant,
  );
  await assert.rejects(
    behavior.handle(Change, { kidId: 'kim' }, async (input) => {
      participant.raise('Ping');
      return input;
    }),
    new RegExp(`after ${MAX_HANDLER_ROUNDS} rounds`),
  );
  assert.deepEqual(log.written, []);
});

test('UnitOfWork runs after-commit event handlers after the save and before the events', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers(
    [
      {
        type: 'TopicMerged',
        afterCommit: true,
        handle: async () => {
          participant.order.push('content');
        },
      },
      {
        type: 'TopicMerged',
        handle: async () => {
          participant.order.push('goals');
        },
      },
    ],
    participant,
  );
  await behavior.handle(Change, { kidId: 'kim' }, async (input) => {
    participant.raise('TopicMerged');
    return input;
  });
  assert.deepEqual(order, ['begin kim', 'goals', 'save kim', 'content', 'events', 'end kim']);
  assert.deepEqual(
    log.written[0].events.map((e) => e.type),
    ['TopicMerged'],
  );
});

test('UnitOfWork: when an event handler before the save throws, after-commit event handlers never run', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log } = withEventHandlers(
    [
      {
        type: 'TopicMerged',
        afterCommit: true,
        handle: async () => {
          participant.order.push('content');
        },
      },
      {
        type: 'TopicMerged',
        handle: async () => {
          throw new Error('boom');
        },
      },
    ],
    participant,
  );
  await assert.rejects(
    behavior.handle(Change, { kidId: 'kim' }, async (input) => {
      participant.raise('TopicMerged');
      return input;
    }),
    /boom/,
  );
  assert.deepEqual(order, ['begin kim', 'end kim']);
  assert.deepEqual(log.written, []);
});

test('UnitOfWork: an after-commit event handler that throws is logged, the others run and the events are written', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, order, log, errors } = withEventHandlers(
    [
      {
        type: 'TopicMerged',
        afterCommit: true,
        handle: async () => {
          throw new Error('boom');
        },
      },
      {
        type: 'TopicMerged',
        afterCommit: true,
        handle: async () => {
          participant.order.push('content');
        },
      },
    ],
    participant,
  );
  const result = await behavior.handle(Change, { kidId: 'kim' }, async () => {
    participant.raise('TopicMerged');
    return 'done';
  });
  assert.equal(result, 'done');
  assert.deepEqual(order, ['begin kim', 'save kim', 'content', 'events', 'end kim']);
  assert.deepEqual(
    log.written[0].events.map((e) => e.type),
    ['TopicMerged'],
  );
  assert.equal(errors.length, 1);
  assert.match(errors[0], /TopicMerged/);
});

test('UnitOfWork: an after-commit event handler must not raise events', async () => {
  const participant = new RaisingParticipant([]);
  const { behavior, log } = withEventHandlers(
    [{ type: 'TopicMerged', afterCommit: true, handle: async () => participant.raise('Sneaky') }],
    participant,
  );
  await assert.rejects(
    behavior.handle(Change, { kidId: 'kim' }, async (input) => {
      participant.raise('TopicMerged');
      return input;
    }),
    /after-commit event handler raised/,
  );
  assert.deepEqual(log.written, []);
});
