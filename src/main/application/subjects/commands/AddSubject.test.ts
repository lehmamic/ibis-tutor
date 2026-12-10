import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeActor, FakeLocks, LIVE_CONVERSATIONS, RecordingEventLog } from '../../../../../test/fakes/goals.ts';
import { InMemorySubjectRepository, subject } from '../../../../../test/fakes/subjects.ts';
import { createMediator, register } from '../../behaviors/createMediator.ts';
import { standardBehaviors } from '../../behaviors/index.ts';
import { AddSubjectCommand, AddSubjectCommandHandler } from './AddSubject.ts';

const KID = 'kim';

function world() {
  const subjects = new InMemorySubjectRepository();
  const events = new RecordingEventLog();
  const mediator = createMediator(
    [register(AddSubjectCommand, new AddSubjectCommandHandler({ subjects }))],
    standardBehaviors({
      conversations: LIVE_CONVERSATIONS,
      logger: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
      actor: new FakeActor(),
      folder: { missing: false, moving: false },
      locks: new FakeLocks(),
      participants: [subjects],
      events,
    }),
  );
  return { subjects, mediator, told: () => events.written.flatMap((w) => w.events) };
}

test('a new subject is saved with an id made from its name and one event', async () => {
  const w = world();
  const added = await w.mediator.send(AddSubjectCommand, {
    kidId: KID,
    name: 'Natur und Technik',
    book: '',
    color: '#336699',
  });
  assert.equal(added.name, 'Natur und Technik');
  assert.match(added.id, /^natur-und-tech/);
  assert.equal(w.subjects.subjects.length, 1);
  assert.deepEqual(
    w.told().map((e) => e.type),
    ['SubjectAdded'],
  );
});

test('a subject with the same name is refused', async () => {
  const w = world();
  w.subjects.subjects = [subject('ma', 'Mathe')];
  await assert.rejects(
    w.mediator.send(AddSubjectCommand, { kidId: KID, name: 'mathe', book: '', color: '#336699' }),
    /gibt es schon/,
  );
  assert.equal(w.subjects.subjects.length, 1);
  assert.equal(w.told().length, 0);
});
