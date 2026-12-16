import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { Session } from '../../../../shared/views/kids.ts';
import { GetTopicDetailsQuery } from './GetTopicDetails.ts';

const KID = 'kim';

test('GetTopicDetails: only the parents see each answer per item and the replaced learning records', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a', 'fr'), topic('tp-old', 'fr', { mergedInto: 'tp-a' }));
  w.content.words.push(
    { id: 'w-1', subject: 'fr', question: 'q-1', answer: 'a-1', topicId: 'tp-old' },
    { id: 'w-2', subject: 'fr', question: 'q-2', answer: 'a-2', topicId: 'tp-a' },
  );
  w.states['w-1'] = { box: 2, streak: 0, last: TODAY };
  const session = (date: string, correct: boolean, mode: Session['mode']) =>
    ({
      date: `${date}T09:00:00.000Z`,
      subject: 'fr',
      mode,
      tasks: [{ topic: 'w', level: 1, correct, attempts: correct ? 1 : 2, wordId: 'w-1' }],
    }) as unknown as Session;
  w.content.sessions.push(session(addDays(TODAY, -1), false, 'flashcards'), session(TODAY, true, 'tutor'));
  w.records.files.set(KID, [
    {
      number: 1,
      subject: 'fr',
      topicIds: ['tp-a'],
      kind: 'understood',
      title: 'Sitzt',
      text: 'a',
      supersededBy: 2,
      created: TODAY,
      by: 'app',
    },
    {
      number: 2,
      subject: 'fr',
      topicIds: ['tp-a'],
      kind: 'wobbling',
      title: 'Wackelt',
      text: 'b',
      created: TODAY,
      by: 'app',
    },
    {
      number: 3,
      subject: 'fr',
      topicIds: ['tp-other'],
      kind: 'understood',
      title: 'Fremd',
      text: 'c',
      created: TODAY,
      by: 'app',
    },
  ]);

  await assert.rejects(w.as('kid').send(GetTopicDetailsQuery, { kidId: KID, topicId: 'tp-a' }), /Eltern/);
  w.actor.parentsOpen = true;
  const view = await w.as('kid').send(GetTopicDetailsQuery, { kidId: KID, topicId: 'tp-old' });

  assert.deepEqual([view.state.practised, view.state.neverPractised], [1, 1], 'a merged topic shows its target');
  assert.deepEqual(
    view.items.map((i) => [i.id, i.question, i.box, i.answers.map((a) => [a.mode, a.correct, a.attempts])]),
    [
      [
        'w-1',
        'q-1',
        2,
        [
          ['tutor', true, 1],
          ['flashcards', false, 2],
        ],
      ],
      ['w-2', 'q-2', null, []],
    ],
    'newest answer first; never practised has no box',
  );
  assert.deepEqual(
    view.records.map((r) => [r.id, r.supersededBy]),
    [
      ['LR-0001', 'LR-0002'],
      ['LR-0002', undefined],
    ],
  );
  await assert.rejects(w.as('kid').send(GetTopicDetailsQuery, { kidId: KID, topicId: 'tp-x' }), /Unknown topic/);
});

test('GetTopicDetails: a broken session file is skipped, and records of a merged topic show on its target', async () => {
  const w = topicMediator();
  w.topics.topics.push(topic('tp-a', 'fr'), topic('tp-old', 'de', { mergedInto: 'tp-a' }));
  w.content.words.push({ id: 'w-1', subject: 'fr', question: 'q-1', answer: 'a-1', topicId: 'tp-a' });
  w.content.sessions.push(
    { subject: 'fr', mode: 'mixed', tasks: [] } as unknown as Session,
    { date: `${TODAY}T09:00:00.000Z`, subject: 'fr', mode: 'mixed', tasks: 'broken' } as unknown as Session,
  );
  w.records.files.set(KID, [
    {
      number: 1,
      subject: 'de',
      topicIds: ['tp-old'],
      kind: 'understood',
      title: 'Merged',
      text: 'a',
      created: TODAY,
      by: 'app',
    },
  ]);
  w.actor.parentsOpen = true;

  const view = await w.as('kid').send(GetTopicDetailsQuery, { kidId: KID, topicId: 'tp-a' });

  assert.deepEqual(
    view.items.map((i) => [i.id, i.answers]),
    [['w-1', []]],
  );
  assert.deepEqual(
    view.records.map((r) => r.title),
    ['Merged'],
  );
});
