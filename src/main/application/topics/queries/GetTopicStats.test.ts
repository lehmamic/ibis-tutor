import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { addMaterial, topic, topicMediator } from '../../../../../test/fakes/topics.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { Session } from '../../../../shared/views/kids.ts';
import { RECENT_DAYS } from '../currentTopics.ts';
import { GetTopicStatsQuery } from './GetTopicStats.ts';

const KID = 'kim';

test('GetTopicStats: tasks, words, material, goals, rates, blocks, last activity and whether a topic is current', async () => {
  const w = topicMediator();
  const long = addDays(TODAY, -RECENT_DAYS - 5);
  w.topics.topics.push(
    topic('tp-a', 'fr', { created: long }),
    topic('tp-old', 'fr', { mergedInto: 'tp-a' }),
    topic('tp-rest', 'fr', { created: long }),
    topic('tp-exam', 'fr', { created: long }),
  );
  addMaterial(w.content, 'm-1', 'fr', 'tp-old');
  w.content.entries[0].created = `${long}T08:00:00.000Z`;
  w.content.tasks.push({ ...w.content.tasks[0], id: 't-2', topic: 'Other' });
  w.content.words.push({ id: 'w-1', subject: 'fr', question: 'q', answer: 'a', topicId: 'tp-a' });
  w.content.subjects.push({
    id: 'fr',
    name: 'Französisch',
    color: '',
    book: '',
    material: 1,
  });
  w.content.jobs[0].result = {
    summary: '',
    kind: 'textbook',
    words: [],
    tasks: [],
    stumblingBlocks: ['Akzent', 'Old'],
    goals: [],
  };
  const session: Session = {
    date: `${TODAY}T09:00:00.000Z`,
    subject: 'fr',
    mode: 'mixed',
    correct: 1,
    total: 3,
    minutes: 5,
    tasks: [
      { topic: 'Tag', level: 1, correct: true, attempts: 1, taskId: 't-m-1' },
      { topic: 'Tag', level: 1, correct: false, attempts: 2, taskId: 't-m-1', tag: 'Akzent' },
      { topic: 'w', level: 1, correct: false, attempts: 1, wordId: 'w-1' },
    ],
  } as unknown as Session;
  w.content.sessions.push(session);
  w.goals.seed(KID, {
    goals: [
      {
        id: 'g-e',
        title: 'E',
        subject: 'fr',
        kind: 'exam',
        scope: { topicIds: ['tp-exam'] },
        targetDate: addDays(TODAY, 5),
        status: 'active',
        created: TODAY,
      },
    ],
  });
  w.states['w-1'] = { box: 5, streak: 0, last: TODAY };
  w.states['t-2'] = { box: 1, streak: 0, last: TODAY };
  const stats = await w.as('kid').send(GetTopicStatsQuery, { kidId: KID });
  assert.deepEqual(Object.keys(stats), ['tp-a', 'tp-rest', 'tp-exam'], 'only live topics');
  const a = stats['tp-a'];
  assert.deepEqual([a.taskIds, a.wordIds, a.materialIds], [['t-m-1', 't-2'], ['w-1'], ['m-1']]);
  assert.equal(a.lastActive, TODAY);
  assert.equal(a.current, true);
  assert.equal(a.rate, 1 / 3);
  assert.deepEqual(a.parts, [
    { tag: 'Tag', count: 1, rate: 0.5, band: 'weak' },
    { tag: 'Other', count: 1, rate: null, band: null },
  ]);
  assert.equal(a.band, 'weak');
  assert.deepEqual(a.state, { method: 'Karteikasten', total: 3, practised: 2, due: 1, secure: 1, dueSecure: 0 });
  assert.equal(a.makingExercises, false);
  assert.deepEqual(
    a.blocks.map((b) => [b.label, b.source]),
    [
      ['Akzent', 'sheet'],
      ['Old', 'sheet'],
    ],
    'the blocks of the approved sheet belong to its topic',
  );
  assert.equal(stats['tp-rest'].current, false, 'nobody touched it for weeks');
  assert.deepEqual(
    Object.keys(stats).filter((id) => stats[id].tile),
    ['tp-a', 'tp-exam'],
    'the current topics are the tiles',
  );
  assert.equal(stats['tp-rest'].rate, null);
  assert.equal(stats['tp-exam'].current, true, 'an exam ahead keeps it current');
  assert.deepEqual(stats['tp-exam'].goalIds, ['g-e']);
  assert.deepEqual(stats['tp-exam'].nextExam, { goalId: 'g-e', title: 'E', date: addDays(TODAY, 5), inDays: 5 });
  assert.equal(stats['tp-a'].nextExam, undefined);
});
