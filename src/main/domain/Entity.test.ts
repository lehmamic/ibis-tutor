// Entity.test.ts – An entity hands out its events once and is equal by type and id.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { DomainEvent } from './DomainEvent.ts';
import { Entity } from './Entity.ts';

class Goal extends Entity {
  constructor(id: string) {
    super(id);
  }

  rename(name: string) {
    this.raise({ type: 'GoalRenamed', name } as DomainEvent);
  }
}

class Topic extends Entity {
  constructor(id: string) {
    super(id);
  }
}

test('an entity hands out its raised events once', () => {
  const goal = new Goal('g1');
  goal.rename('Brüche');
  goal.rename('Dezimalzahlen');
  assert.deepEqual(
    goal.takeEvents().map((e) => e.type),
    ['GoalRenamed', 'GoalRenamed'],
  );
  assert.deepEqual(goal.takeEvents(), []);
});

test('entities are equal by type and id', () => {
  assert.equal(new Goal('a').equals(new Goal('a')), true);
  assert.equal(new Goal('a').equals(new Goal('b')), false);
  assert.equal(new Goal('a').equals(new Topic('a')), false);
  assert.equal(new Goal('a').equals(undefined), false);
});
