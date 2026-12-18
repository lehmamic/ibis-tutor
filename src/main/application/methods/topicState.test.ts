import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TODAY } from '../../../../test/fakes/goals.ts';
import { testMethods } from '../../../../test/fakes/methods.ts';
import { topic } from '../../../../test/fakes/topics.ts';
import type { Task, Word } from '../../domain/content/types.ts';
import type { StumblingBlock } from '../../domain/methods/stumblingBlocks.ts';
import { topicState, type TopicStateSource } from './topicState.ts';

const block = (label: string, itemIds: string[]): StumblingBlock => ({
  label,
  source: itemIds.length ? 'practice' : 'sheet',
  n: itemIds.length,
  days: 0,
  since: TODAY,
  stuck: false,
  itemIds,
});

const source = (blocks: StumblingBlock[]): TopicStateSource => ({
  methods: testMethods,
  topics: [topic('tp-a')],
  content: {
    tasks: [{ id: 't1', subject: 'fr', topic: 'A', topicId: 'tp-a' } as Task],
    words: [{ id: 'w1', subject: 'fr', question: 'q', answer: 'a', topicId: 'tp-a' } as Word],
    subjects: [{ id: 'fr' }],
  },
  states: {},
  sessions: [],
  ratings: {},
  known: new Set(),
  blocks: new Map([['tp-a', { active: blocks }]]),
  today: TODAY,
});

test('with a limit, a block from a worksheet photo stays, and a practice block only with items inside the limit', () => {
  const state = topicState(
    source([block('Übertrag', []), block('Akzent', ['t1']), block('Artikel', ['w1'])]),
    topic('tp-a'),
    { limit: { kinds: ['words'] } },
  );
  assert.deepEqual(
    state.blocks.map((b) => b.label),
    ['Übertrag', 'Artikel'],
  );
});
