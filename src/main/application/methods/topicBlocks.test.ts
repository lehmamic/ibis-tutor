import assert from 'node:assert/strict';
import { test } from 'node:test';

import { topic } from '../../../../test/fakes/topics.ts';
import type { Session, SessionTask } from '../../domain/kids/types.ts';
import { UNSPECIFIC_TAG } from '../../domain/practice/checkAnswer.ts';
import { answersByTopic, subjectBlocks, topicBlocks } from './topicBlocks.ts';

const topics = [
  topic('tp-a', 'fr'),
  topic('tp-old', 'fr', { mergedInto: 'tp-a' }),
  topic('tp-b', 'fr'),
  topic('tp-m', 'ma'),
];
const content = {
  tasks: [
    { id: 't1', topicId: 'tp-old' },
    { id: 't2', topicId: 'tp-b' },
    { id: 'm1', topicId: 'tp-m' },
  ],
  words: [],
};
const subjects = [
  { id: 'fr', name: 'Französisch' },
  { id: 'ma', name: 'Mathe' },
];
const wrong = (taskId: string, over: Partial<SessionTask> = {}): SessionTask => ({
  topic: 'Teil',
  level: 1,
  correct: false,
  attempts: 2,
  taskId,
  ...over,
});
const session = (subject: string, date: string, tasks: SessionTask[]): Session =>
  ({
    subject,
    mode: 'mixed',
    date: `${date}T08:00:00.000Z`,
    total: tasks.length,
    correct: 0,
    stars: 0,
    tasks,
  }) as Session;

test('a block belongs to the live topic of the items, a variant counts for its base', () => {
  const sessions = [
    session('fr', '2026-12-01', [wrong('t1', { tag: 'Akzent' }), wrong('t1~v1', { tag: 'Akzent' })]),
    session('fr', '2026-12-02', [wrong('t1', { tag: 'Akzent' }), wrong('t2', { tag: 'Akzent' })]),
  ];
  const blocks = topicBlocks({ topics, content, subjects, sessions, jobs: [] });
  assert.deepEqual(
    blocks.get('tp-a')?.active.map((b) => [b.label, b.n, b.itemIds]),
    [['Akzent', 3, ['t1']]],
  );
  assert.deepEqual(blocks.get('tp-b')?.active, [], 'one mistake in another topic is no block');
  assert.deepEqual(subjectBlocks(blocks, topics, 'fr'), [
    { topicId: 'tp-a', topic: 'tp-a', label: 'Akzent', stuck: false },
  ]);
});

test('in maths only the diagnosis gives the label, never the free tag', () => {
  const diagnosis = { label: 'regrouping', step: '9 + 3 = 11' } as const;
  const days = ['2026-12-01', '2026-12-01', '2026-12-02'];
  const tagged = days.map((d) => session('ma', d, [wrong('m1', { tag: 'Plus' })]));
  assert.deepEqual(topicBlocks({ topics, content, subjects, sessions: tagged, jobs: [] }).get('tp-m')?.active, []);
  const diagnosed = days.map((d) => session('ma', d, [wrong('m1', { tag: 'Übertrag', diagnosis })]));
  const blocks = topicBlocks({ topics, content, subjects, sessions: diagnosed, jobs: [] });
  assert.deepEqual(
    blocks.get('tp-m')?.active.map((b) => b.label),
    ['Übertrag'],
  );
});

test('the blocks of an approved worksheet photo belong to the topic of its job, not to the subject', () => {
  const job = (status: 'approved' | 'waiting', topicId?: string) => ({
    status,
    topicId,
    created: '2026-12-01T08:00:00.000Z',
    result: { stumblingBlocks: ['Minus'] } as never,
  });
  const blocks = topicBlocks({
    topics,
    content,
    subjects,
    sessions: [],
    jobs: [job('approved', 'tp-old'), job('waiting', 'tp-b'), job('approved')],
  });
  assert.deepEqual([...blocks.keys()], ['tp-a']);
  assert.equal(blocks.get('tp-a')?.active[0].source, 'sheet');
});

test('three wrong answers with only a fallback tag on two days form no block', () => {
  const days = ['2026-12-01', '2026-12-01', '2026-12-02'];
  for (const tag of [UNSPECIFIC_TAG, 'Teil', 'tp-a']) {
    const sessions = days.map((d) => session('fr', d, [wrong('t1', { tag })]));
    assert.deepEqual(topicBlocks({ topics, content, subjects, sessions, jobs: [] }).get('tp-a')?.active, [], tag);
  }
});

test('a broken session file without tasks or date is read as empty, the valid ones still count', () => {
  const valid = session('fr', '2026-12-01', [wrong('t1', { tag: 'Akzent' })]);
  const broken = [
    { subject: 'fr', date: '2026-12-02' },
    { subject: 'fr', tasks: valid.tasks },
  ] as unknown as Session[];
  const answers = answersByTopic({ topics, content, subjects, sessions: [...broken, valid] });
  assert.deepEqual(answers.get('tp-a'), [
    { itemId: 't1', correct: false, date: '2026-12-01T08:00:00.000Z', label: 'Akzent' },
  ]);
});
