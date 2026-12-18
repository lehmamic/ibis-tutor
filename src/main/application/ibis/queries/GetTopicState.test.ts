import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../../test/fakes/goals.ts';
import { ibisWorld } from '../../../../../test/fakes/ibis.ts';
import { newLesson } from '../../../../../test/fakes/lessons.ts';
import { feedbackNote, STEP_WAY } from '../../../../../test/fakes/sheetFeedback.ts';
import { addDays } from '../../../../shared/contracts/dates.ts';
import type { Session } from '../../../domain/kids/types.ts';
import { GetTopicStateQuery } from './GetTopicState.ts';

const answer = (id: string, correct: boolean, tag?: string) => ({
  topic: 'Familie',
  level: 2,
  correct,
  attempts: 1,
  ...(id.startsWith('w-') ? { wordId: id } : { taskId: id }),
  ...(tag ? { tag } : {}),
});

const session = (date: string, tasks: ReturnType<typeof answer>[]): Session =>
  ({ subject: 'fr', mode: 'tutor', date, total: tasks.length, correct: 0, stars: 0, tasks }) as Session;

test('the state of a topic names its phase, its counts, and what the kid got right at the first try', async () => {
  const w = ibisWorld();
  w.record.sessions.push(
    session(addDays(TODAY, -20), [answer('a1', true), answer('a2', false, 'Akzent')]),
    session(addDays(TODAY, -10), [answer('a2', false, 'Akzent'), answer('a2', false, 'Akzent')]),
    session(addDays(TODAY, -2), [answer('a1', false), answer('a2', true), answer('w-a~v1', true)]),
  );
  w.record.content.states = { a1: { box: 1, streak: 0, last: TODAY, missed: true } };
  const [state] = await w.tool(GetTopicStateQuery, { topicId: 'tp-a' });
  assert.deepEqual(
    {
      phase: state.phase,
      label: state.label,
      total: state.total,
      practised: state.practised,
      neverPractised: state.neverPractised,
    },
    { phase: 'overview', label: 'Überblick', total: 3, practised: 1, neverPractised: 2 },
  );
  assert.deepEqual(state.firstTry.sort(), ['a1', 'w-a'], 'a variant counts for its base, a later right answer not');
  assert.deepEqual(state.recent, { right: 2, total: 3 });
  assert.deepEqual(state.blocks, [
    { label: 'Akzent', source: 'practice', n: 3, days: 2, since: addDays(TODAY, -10), stuck: false },
  ]);
  assert.equal(state.selfRating, null);
});

test('the self-rating counts only while the topic has no answers, and recorded prior knowledge is left out', async () => {
  const w = ibisWorld();
  w.ratings.files.set('kim', {
    'tp-b': { level: 'known', date: '2026-12-01' },
    'tp-a': { level: 'known', date: TODAY },
  });
  w.record.content.states = { a1: { box: 1, streak: 1, last: TODAY } };
  w.record.sessions.push(session(TODAY, [answer('a1', true)]));
  w.workspace.records.files.set('kim', [
    {
      number: 1,
      subject: 'fr',
      topicIds: ['tp-a'],
      kind: 'priorKnowledge',
      title: 'Kann schon',
      text: 'a1 sitzt.',
      itemIds: ['a1'],
      created: TODAY,
      by: 'ibis',
    },
  ]);
  const states = await w.tool(GetTopicStateQuery, { goalId: 'g-1' });
  assert.deepEqual(
    states.map((s) => s.topicId),
    ['tp-a'],
  );
  assert.deepEqual(states[0].selfRating, { level: 'known', date: TODAY, counts: false });
  assert.deepEqual([states[0].firstTry, states[0].priorKnown], [[], 1]);
  const [b] = await w.tool(GetTopicStateQuery, { topicId: 'tp-b' });
  assert.deepEqual(b.selfRating, { level: 'known', date: '2026-12-01', counts: true });
  await assert.rejects(w.tool(GetTopicStateQuery, {}), /topicId, goalId or stepId/);
  await assert.rejects(w.tool(GetTopicStateQuery, { topicId: 'nope' }), /Unknown topic/);
});

test('a goal with a limit counts only its items, with answers from any time, and compares the self-rating', async () => {
  const w = ibisWorld();
  w.goals.seed('kim', {
    goals: [
      {
        id: 'g-1',
        title: 'Voci',
        subject: 'fr',
        kind: 'exam',
        targetDate: addDays(TODAY, 5),
        scope: { topicIds: ['tp-a'], limit: { text: 'nur Wörter', kinds: ['words'] } },
        status: 'active',
        created: TODAY,
      },
    ],
    plan: [],
  });
  const long = addDays(TODAY, -20);
  w.record.content.states = {
    'w-a': { box: 5, streak: 0, last: long },
    a1: { box: 2, streak: 0, last: TODAY },
  };
  w.record.sessions.push(
    { ...session(long, [answer('w-a', true)]), goalId: 'g-old' } as Session,
    session(
      addDays(TODAY, -2),
      [1, 2, 3, 4, 5].map(() => answer('w-a', true)),
    ),
  );
  w.ratings.files.set('kim', { 'tp-a': { level: 'new', date: addDays(TODAY, -3) } });
  const record = (number: number, title: string, supersededBy?: number) => ({
    number,
    subject: 'fr',
    topicIds: ['tp-a'],
    kind: 'understood' as const,
    title,
    text: '…',
    created: TODAY,
    by: 'ibis' as const,
    ...(supersededBy ? { supersededBy } : {}),
  });
  w.workspace.records.files.set('kim', [record(1, 'Alt', 2), record(2, 'Akzente sitzen')]);
  const [state] = await w.tool(GetTopicStateQuery, { goalId: 'g-1' });
  assert.deepEqual(
    [state.total, state.practised, state.secure, state.inProgress, state.neverPractised, state.dueSecure],
    [1, 1, 1, 0, 0, 1],
    'only the word counts, and the secure word is due again',
  );
  assert.equal(state.lastPractised, long);
  assert.deepEqual(
    state.records.map((r) => r.title),
    ['Akzente sitzen'],
  );
  assert.deepEqual(state.selfRating, { level: 'new', date: addDays(TODAY, -3), counts: false, fits: false });
  const [whole] = await w.tool(GetTopicStateQuery, { topicId: 'tp-a' });
  assert.deepEqual([whole.total, whole.inProgress], [3, 1]);
});

test('a new topic with a ready lesson gets the advice to start with it', async () => {
  const w = ibisWorld();
  w.lessons.files.set('kim', [
    { ...newLesson('ls-1', { topicId: 'tp-a' }), status: 'ready', progress: { solved: [] } },
  ]);
  const [state] = await w.tool(GetTopicStateQuery, { topicId: 'tp-a' });
  assert.equal(state.practised, 0);
  assert.deepEqual(state.lesson, { recommend: 'new', lessonId: 'ls-1' });
});

test('the topic names its ways from school, and the same mistake on sheets alone makes a stumbling block', async () => {
  const w = ibisWorld();
  w.workspace.notes.files.set('kim', [feedbackNote({ topicId: 'tp-a' }), feedbackNote({ id: 'n-2', topicId: 'tp-b' })]);
  const sheet = (date: string, ids: string[]) => ({
    ...session(
      date,
      ids.map((id) => answer(id, false, 'Übertrag')),
    ),
    mode: 'worksheet' as const,
  });
  w.record.sessions.push(sheet(addDays(TODAY, -5), ['a1', 'a2']), sheet(addDays(TODAY, -2), ['a1']));
  const [state] = await w.tool(GetTopicStateQuery, { topicId: 'tp-a' });
  assert.deepEqual(
    state.schoolWays.map((s) => s.way),
    [STEP_WAY],
  );
  assert.deepEqual(
    state.blocks.map((b) => [b.label, b.n, b.days]),
    [['Übertrag', 3, 2]],
  );
});
